import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const moduleUrl = new URL('../src/host-secrets-store.mjs', import.meta.url).href;
function resolveInFixture(t, extra = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'auth-host-selector-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const home = path.join(root, 'home');
  const project = path.join(root, 'project');
  fs.mkdirSync(home); fs.mkdirSync(project);
  const env = { PATH: process.env.PATH, HOME: home, USERPROFILE: home, ...extra };
  const command = `const { hostSecretsBrainDir } = await import(${JSON.stringify(moduleUrl)}); console.log(hostSecretsBrainDir());`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', command], { cwd: project, env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  // Resolving a path alone must not create either authority or project state.
  assert.deepEqual(fs.readdirSync(home), []);
  assert.deepEqual(fs.readdirSync(project), []);
  return { value: result.stdout.trim(), root, home };
}

test('project-pinned environment variables cannot select the host store', t => {
  const result = resolveInFixture(t, { AGENT_DIR: '/fixture/project/.agent', TR_BRAIN: '/fixture/project/brain' });
  assert.equal(result.value, path.join(result.home, '.agent', 'skills', 'total-recall'));
});

test('explicit secrets brain is the highest-priority operational override', t => {
  const result = resolveInFixture(t, { TR_SECRETS_BRAIN: '/fixture/explicit', _TR_TEST_BRAIN_DIR: '/fixture/test-brain', _TR_TEST_AGENT_DIR: '/fixture/test-agent', AGENT_DIR: '/fixture/project' });
  assert.equal(result.value, '/fixture/explicit');
});

test('a disposable test brain remains isolated without a production override', t => {
  const result = resolveInFixture(t, { _TR_TEST_BRAIN_DIR: '/fixture/test-brain', _TR_TEST_AGENT_DIR: '/fixture/test-agent' });
  assert.equal(result.value, '/fixture/test-brain');
});

test('a disposable test agent root supplies its own brain layout', t => {
  const result = resolveInFixture(t, { _TR_TEST_AGENT_DIR: '/fixture/test-agent' });
  assert.equal(result.value, path.join('/fixture/test-agent', 'skills', 'total-recall'));
});

test('the selector is declared as an auth runtime module', () => {
  const manifest = JSON.parse(fs.readFileSync(new URL('../plugin.json', import.meta.url), 'utf8'));
  assert.equal(manifest.runtime.modules['host-secrets-store'], 'src/host-secrets-store.mjs');
});
