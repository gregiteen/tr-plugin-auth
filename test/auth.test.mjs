import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(__dirname, '..');
const CLI_PATH = path.join(PLUGIN_ROOT, 'cli.mjs');
const PLUGIN_JSON = path.join(PLUGIN_ROOT, 'plugin.json');

const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'auth-cli-owner-'));
const oldEnv = Object.fromEntries(['AGENT_DIR','TR_BRAIN','TR_SECRETS_BRAIN','TR_SECRETS_PASSWORD','TR_SECRETS_NO_KEYCHAIN','TR_ENV_FILE','TR_PACKAGE_ROOT'].map(key => [key, process.env[key]]));
Object.assign(process.env, { TR_PACKAGE_ROOT: path.join(PLUGIN_ROOT, 'node_modules/total-recall-brain'), AGENT_DIR: fixtureRoot, TR_BRAIN: path.join(fixtureRoot, 'brain'), TR_SECRETS_BRAIN: path.join(fixtureRoot, 'brain'), TR_SECRETS_PASSWORD: 'owner-fixture-password-only', TR_SECRETS_NO_KEYCHAIN: '1', TR_ENV_FILE: '/nonexistent/auth-owner.env' });
after(() => { fs.rmSync(fixtureRoot, { recursive: true, force: true }); for (const [key,value] of Object.entries(oldEnv)) if (value === undefined) delete process.env[key]; else process.env[key] = value; });

describe('Auth Plugin Contract & Manifest', () => {
  it('declares the native Auth Home and no legacy card', () => {
    assert.ok(fs.existsSync(PLUGIN_JSON));
    const manifest = JSON.parse(fs.readFileSync(PLUGIN_JSON, 'utf8'));
    assert.equal(manifest.id, 'auth');
    assert.equal(manifest.card_face, undefined);
    assert.equal(manifest.ui.elements.some(element => element.kind === 'card'), false);
    assert.equal(manifest.ui.design_tokens, 'DESIGN.md');
    assert.ok(manifest.ui.elements.some(element => element.id === manifest.ui.home && element.kind === 'panel' && element.tag === 'tr-auth-home'));
    const subNames = manifest.cli.subcommands.map((s) => s.name);
    assert.ok(subNames.includes('status'));
    assert.ok(subNames.includes('audit'));
    assert.ok(subNames.includes('rotate'));
    assert.ok(subNames.includes('passkey'));
    assert.ok(subNames.includes('google'));
    for (const command of ['agent', 'key', 'secret']) {
      assert.equal(manifest.cli.subcommands.find(operation => operation.name === command)?.sensitive_output, true);
    }
  });

  it('ships the Home and the separate browser account panel', () => {
    const home = fs.readFileSync(path.join(PLUGIN_ROOT, 'ui', 'home.js'), 'utf8');
    const panel = fs.readFileSync(path.join(PLUGIN_ROOT, 'ui', 'panel.js'), 'utf8');
    assert.ok(home.includes("customElements.define('tr-auth-home', AuthHome)"));
    assert.ok(panel.includes("customElements.define('tr-auth-panel', AuthPanel)"));
  });
});

describe('Auth CLI Operations', () => {
  it('runs auth --help successfully', () => {
    const res = spawnSync('node', [CLI_PATH, '--help'], { encoding: 'utf8' });
    assert.equal(res.status, 0);
    assert.ok(res.stdout.includes('total-recall auth'));
    assert.ok(res.stdout.includes('status'));
    assert.ok(res.stdout.includes('audit'));
    assert.ok(res.stdout.includes('rotate'));
    assert.ok(res.stdout.includes('passkey'));
    assert.ok(res.stdout.includes('google'));
  });

  it('runs auth status --json successfully', () => {
    const res = spawnSync('node', [CLI_PATH, 'status', '--json'], { encoding: 'utf8' });
    assert.equal(res.status, 0);
    const json = JSON.parse(res.stdout);
    assert.ok(json.passkey);
    assert.equal(json.passkey.enabled, true);
    assert.ok(json.google_oauth2);
  });

  it('runs auth passkey list --json successfully', () => {
    const res = spawnSync('node', [CLI_PATH, 'passkey', 'list', '--json'], { encoding: 'utf8' });
    assert.equal(res.status, 0);
    const json = JSON.parse(res.stdout);
    assert.ok(Array.isArray(json.passkeys));
  });

  it('runs auth session --json successfully', () => {
    const res = spawnSync('node', [CLI_PATH, 'session', '--json'], { encoding: 'utf8' });
    assert.equal(res.status, 0);
    const json = JSON.parse(res.stdout);
    assert.equal(json.mode, 'secure-http-only-cookie');
    assert.equal(json.ttl_hours, 24);
  });

  it('returns exit code 2 when Google OAuth is unconfigured without secrets', () => {
    const res = spawnSync('node', [CLI_PATH, 'google', '--json'], {
      encoding: 'utf8',
      env: { ...process.env, GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' },
    });
    assert.equal(res.status, 2);
    const json = JSON.parse(res.stdout);
    assert.equal(json.configured, false);
  });

  it('refuses ambient Google credentials as an alternate store', () => {
    const res = spawnSync('node', [CLI_PATH, 'google', '--json'], {
      encoding: 'utf8',
      env: {
        ...process.env,
        GOOGLE_CLIENT_ID: 'test-google-client-id.apps.googleusercontent.com',
        GOOGLE_CLIENT_SECRET: 'test-client-secret',
        TR_HOST: 'http://localhost:3000',
      },
    });
    assert.equal(res.status, 2);
    const json = JSON.parse(res.stdout);
    assert.equal(json.configured, false);
  });

  it('runs auth audit --json and returns security baseline findings', () => {
    const res = spawnSync('node', [CLI_PATH, 'audit', '--json'], { encoding: 'utf8' });
    const json = JSON.parse(res.stdout);
    assert.equal(json.audit, 'Total Recall Auth Security Baseline');
    assert.ok(Array.isArray(json.findings));
  });

  it('audits the canonical passkey state rather than a leftover JSON file', async () => {
    const brain = path.join(fixtureRoot, 'audit-canonical');
    const { authState } = await import('../src/metadata-state.mjs');
    const { resolveWebAuthnPath } = await import('../src/webauthn-store.mjs');
    const legacyPath = resolveWebAuthnPath(brain);
    const state = authState(legacyPath);
    state.write({ version: 1, credentials: [] });
    fs.writeFileSync(legacyPath, '{}', { mode: 0o644 });

    const audit = () => {
      const result = spawnSync('node', [CLI_PATH, 'audit', '--json'], {
        encoding: 'utf8', env: { ...process.env, TR_SECRETS_BRAIN: brain },
      });
      const report = JSON.parse(result.stdout);
      return { exit: result.status, passkey: report.findings.find(finding => finding.target === 'webauthn.json') };
    };

    assert.deepEqual(audit(), { exit: 0, passkey: undefined });
    fs.chmodSync(state.documentPath, 0o644);
    const insecure = audit();
    assert.equal(insecure.exit, 1);
    assert.match(insecure.passkey.message, /permissions are 644/);

    fs.chmodSync(state.documentPath, 0o600);
    fs.writeFileSync(state.documentPath, 'malformed fixture');
    const corrupt = audit();
    assert.equal(corrupt.exit, 1);
    assert.equal(corrupt.passkey.severity, 'HIGH');
    assert.match(corrupt.passkey.message, /validate the Auth passkey state/);
  });

  it('runs auth rotate --json to cycle session credentials safely', () => {
    const res = spawnSync('node', [CLI_PATH, 'rotate', '--json'], { encoding: 'utf8' });
    const json = JSON.parse(res.stdout);
    assert.ok(json.rotated !== undefined);
  });

  it('runs subcommands with --help cleanly without mutations or exceptions', () => {
    for (const sub of ['status', 'audit', 'rotate', 'passkey', 'google', 'key', 'agent', 'password', 'session', 'probe']) {
      const res = spawnSync('node', [CLI_PATH, sub, '--help'], { encoding: 'utf8' });
      assert.equal(res.status, 0, `auth ${sub} --help exited with ${res.status}`);
      assert.ok(res.stdout.toLowerCase().includes('usage:'), `auth ${sub} --help output did not include usage`);
    }
  });

  it('formats human-readable text for auth key when --json is omitted', () => {
    const res = spawnSync('node', [CLI_PATH, 'key'], { encoding: 'utf8' });
    assert.equal(res.status, 0);
    assert.ok(res.stdout.includes('Access Keys:'));
  });

  it('reports password state cleanly via auth password status', () => {
    const res = spawnSync('node', [CLI_PATH, 'password', 'status', '--json'], { encoding: 'utf8' });
    assert.equal(res.status, 0);
    const json = JSON.parse(res.stdout);
    assert.equal(typeof json.configured, 'boolean');
  });
});


describe('Explicit selected-store CLI reads', () => {
  it('returns missing without consulting the global store and propagates corruption', async () => {
    const { saveSecretsSync } = await import('../src/secrets-gateway.mjs');
    saveSecretsSync(path.join(fixtureRoot, 'skills/total-recall'), { GLOBAL_ONLY_FIXTURE: 'must-not-read-global' });
    const selected = path.join(fixtureRoot, 'selected-cli');
    const env = { ...process.env, TR_SECRETS_BRAIN: selected };
    const run = (...args) => spawnSync(process.execPath, [CLI_PATH, 'secret', ...args], { env, encoding: 'utf8' });
    const missing = run('get', 'GLOBAL_ONLY_FIXTURE', '--json');
    assert.equal(missing.status, 0, missing.stderr);
    assert.deepEqual(JSON.parse(missing.stdout), { found: false });
    fs.mkdirSync(path.join(selected, 'config'), { recursive: true });
    fs.writeFileSync(path.join(selected, 'config/secrets.enc'), 'corrupt-fixture');
    const corrupt = run('get', 'GLOBAL_ONLY_FIXTURE', '--json');
    assert.notEqual(corrupt.status, 0);
    assert.equal(corrupt.stdout.trim(), '');
  });
});
