import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Regression: `node cli.mjs secret list` hid the host-runtime refusal behind
// "Auth operation failed; verify store access and arguments", which sends the
// reader to the store when the store is fine.
const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function direct(args) {
  return spawnSync(process.execPath, [path.join(PLUGIN_ROOT, 'cli.mjs'), ...args], {
    cwd: PLUGIN_ROOT,
    encoding: 'utf8',
    env: { PATH: process.env.PATH, HOME: process.env.HOME, TR_SECRETS_NO_KEYCHAIN: '1', TR_ENV_FILE: '/nonexistent/direct-run.env' },
  });
}

test('run outside the host, the CLI names the way to run it and fails', () => {
  const r = direct(['secret', 'list', '--json']);
  assert.equal(r.status, 1);
  assert.equal(r.stdout, '');
  assert.match(JSON.parse(r.stderr).error, /total-recall auth/);
});

test('help still works outside the host', () => {
  const r = direct(['--help']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Usage: total-recall auth/);
});
