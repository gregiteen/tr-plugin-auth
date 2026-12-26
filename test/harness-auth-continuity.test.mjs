import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AGENT_LOGIN_PROFILES, probeAgentAuth, verifyHarnessContinuity } from '../src/agent-login.mjs';

function makeTempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-auth-cont-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('AGENT_LOGIN_PROFILES.agy uses agy login --no-browser and agy login --status', () => {
  assert.deepEqual(AGENT_LOGIN_PROFILES.agy.loginArgs, ['login', '--no-browser']);
  assert.equal(AGENT_LOGIN_PROFILES.agy.probeArgs, 'login --status');
  assert.equal(AGENT_LOGIN_PROFILES.agy.keychainSensitiveOnSsh, true);
});

test('probeAgentAuth distinguishes macOS headless SSH keyring_locked from needs_auth', async (t) => {
  const home = makeTempDir(t);
  const cliDir = path.join(home, '.gemini', 'antigravity-cli');
  fs.mkdirSync(cliDir, { recursive: true });
  fs.writeFileSync(path.join(cliDir, 'antigravity-oauth-token'), 'placeholder', 'utf8');

  const locked = await probeAgentAuth('agy', {
    env: { SSH_CONNECTION: '100.64.0.2 12345 100.64.0.6 22' },
    platform: 'darwin',
    home,
    run: async () => ({ ok: false, code: 1, stdout: '', stderr: 'Error: not signed in' }),
  });
  assert.equal(locked.ok, false);
  assert.equal(locked.status, 'keyring_locked');

  const authed = await probeAgentAuth('agy', {
    env: {},
    platform: 'linux',
    home,
    run: async () => ({ ok: true, code: 0, stdout: 'Signed in', stderr: '' }),
  });
  assert.equal(authed.ok, true);
  assert.equal(authed.status, 'authenticated');
});

test('verifyHarnessContinuity verifies auth, 0600 carrier, thin-client reachability, and codex homes', async (t) => {
  const home = makeTempDir(t);
  fs.mkdirSync(path.join(home, '.agent'), { recursive: true });
  const envFile = path.join(home, '.agent', 'tr.env');
  fs.writeFileSync(envFile, 'TR_SECRETS_PASSWORD=redacted\n', { mode: 0o600 });

  const okRes = await verifyHarnessContinuity({
    harness: 'agy',
    home,
    platform: 'linux',
    env: { TR_REMOTE_URL: 'http://100.64.0.1:3900', TOTAL_RECALL_TOKEN: 'tok_test' },
    run: async () => ({ ok: true, code: 0, stdout: 'Signed in', stderr: '' }),
    fetchImpl: async () => ({ ok: true, status: 200 }),
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.carrier.mode_ok, true);
  assert.equal(okRes.thin_client.reachable, true);
  assert.deepEqual(okRes.issues, []);

  const staleCodex = await verifyHarnessContinuity({
    harness: 'codex',
    home,
    platform: 'linux',
    env: { TR_REMOTE_URL: 'http://100.64.0.1:3900', TOTAL_RECALL_TOKEN: 'tok_test' },
    run: async () => ({ ok: true, code: 0, stdout: 'Logged in', stderr: '' }),
    fetchImpl: async () => ({ ok: true, status: 200 }),
    codexStatusFn: async () => ({
      store: { fingerprint: 'aaa111' },
      homes: [{ home: '/home/u/.codex', state: 'store-newer' }],
    }),
  });
  assert.equal(staleCodex.ok, false);
  assert.ok(staleCodex.issues.includes('codex:stale_homes_1'));
});
