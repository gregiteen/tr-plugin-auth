import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Regression: `auth secret list --json` reached a pipe cut off at 64 KiB on macOS, and
// every report that ends in process.exit(1) had the same defect inside this CLI.
// These read through a real shell pipe: spawn's own 'pipe' stdio is a socket pair.
const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI_PATH = path.join(PLUGIN_ROOT, 'src', 'cli-secret.mjs');
const CLI = pathToFileURL(CLI_PATH).href;
const STORE = pathToFileURL(path.join(PLUGIN_ROOT, 'src', 'secrets-store.mjs')).href;
const FIXTURE_VALUE = 'pipe-fixture-value-123456';

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-stdout-pipe-'));
  const brain = path.join(root, 'home', '.agent', 'skills', 'total-recall');
  fs.mkdirSync(brain, { recursive: true });
  const env = {
    PATH: process.env.PATH,
    HOME: path.join(root, 'home'),
    TR_PACKAGE_ROOT: path.join(PLUGIN_ROOT, 'node_modules', 'total-recall-brain'),
    TR_SECRETS_PASSWORD: 'stdout-pipe-fixture-password',
    TR_SECRETS_NO_KEYCHAIN: '1',
    TR_ENV_FILE: '/nonexistent/stdout-pipe.env',
  };
  return { root, brain, env };
}

function throughPipe(f, name, source) {
  const file = path.join(f.root, name);
  fs.writeFileSync(file, source);
  return spawnSync('sh', ['-c', `{ '${process.execPath}' '${file}'; echo "status=$?" >&2; } | cat`], {
    cwd: f.root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, env: f.env,
  });
}

test('secret list --json read through a pipe parses whole and holds no value', () => {
  const f = fixture();
  try {
    const repos = Array.from({ length: 4000 }, (_, i) => `fixture-repository-with-a-long-name-${String(i).padStart(4, '0')}`);
    const r = throughPipe(f, 'list.mjs', `
      const store = await import(${JSON.stringify(STORE)});
      await store.setSecret(${JSON.stringify(f.brain)}, 'PIPE_FIXTURE_KEY', ${JSON.stringify(FIXTURE_VALUE)});
      await store.updateSecretMeta(${JSON.stringify(f.brain)}, 'PIPE_FIXTURE_KEY', { repos: ${JSON.stringify(repos)} });
      const cli = await import(${JSON.stringify(CLI)});
      await cli.default(['list', '--json']);
    `);
    assert.match(r.stderr, /status=0/, r.stderr);
    assert.ok(r.stdout.length > 128 * 1024, `fixture must exceed the pipe buffer, got ${r.stdout.length}`);
    const parsed = JSON.parse(r.stdout);
    assert.equal(parsed.keys.length, 1);
    assert.equal(parsed.keys[0].repos.length, repos.length);
    assert.equal(r.stdout.includes(FIXTURE_VALUE), false, 'list never prints a secret value');
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test('a command that fails keeps the output it already printed, and its status', () => {
  const f = fixture();
  try {
    const size = 300 * 1024;
    const r = throughPipe(f, 'failing.mjs', `
      const cli = await import(${JSON.stringify(CLI)});
      process.stdout.write('x'.repeat(${size}));
      await cli.default(['no-such-command']);
      console.log('unreachable');
    `);
    assert.match(r.stderr, /status=1/, r.stderr);
    assert.ok(r.stdout.startsWith('x'.repeat(size)), `lost output: got ${r.stdout.length} bytes`);
    assert.equal(r.stdout.includes('unreachable'), false, 'a failing command stops where it failed');
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test('the secret CLI has no exit that can drop buffered output', () => {
  const bare = fs.readFileSync(CLI_PATH, 'utf8').split('\n').filter((line) => /process\.exit\(/.test(line));
  // Ctrl-C at a raw-mode prompt has only ever printed a newline.
  assert.deepEqual(bare.map((line) => line.trim()), ['process.exit(130);']);
});
