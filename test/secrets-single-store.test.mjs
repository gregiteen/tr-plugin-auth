import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Regression: `auth secret` used to resolve its store with the auto layer, so
// running it inside any repo that had a project brain wrote that repo's own
// secrets.enc. Eleven stores grew that way and drifted apart. There is one store.
const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = pathToFileURL(path.join(PLUGIN_ROOT, 'src', 'cli-secret.mjs')).href;

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-one-store-'));
  const home = path.join(root, 'home');
  const project = path.join(root, 'work', 'app');
  const projectBrain = path.join(project, '.agent', 'skills', 'total-recall');
  fs.mkdirSync(path.join(home, '.agent', 'skills', 'total-recall'), { recursive: true });
  fs.mkdirSync(projectBrain, { recursive: true });
  fs.writeFileSync(path.join(projectBrain, 'SKILL.md'), '# project brain\n');
  return { root, home, project, globalBrain: path.join(home, '.agent', 'skills', 'total-recall'), projectBrain };
}

function run(f, args, overrides = {}) {
  // No AGENT_DIR or TR_SECRETS_BRAIN: those pin the store and would hide the bug.
  return spawnSync(process.execPath, ['--input-type=module', '-e', `const m = await import(${JSON.stringify(CLI)}); await m.default(${JSON.stringify(args)});`], {
    cwd: f.project,
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH,
      HOME: f.home,
      TR_PACKAGE_ROOT: path.join(PLUGIN_ROOT, 'node_modules', 'total-recall-brain'),
      TR_SECRETS_PASSWORD: 'single-store-fixture-password',
      TR_SECRETS_NO_KEYCHAIN: '1',
      TR_ENV_FILE: '/nonexistent/single-store.env',
      ...overrides,
    },
  });
}

test('a project brain in the cwd never gets its own secrets store', () => {
  const f = fixture();
  try {
    const r = run(f, ['set', 'ONE_STORE_FIXTURE_KEY', 'fixture-value-123456']);
    assert.equal(r.status, 0, r.stderr);
    assert.ok(fs.existsSync(path.join(f.globalBrain, 'config', 'secrets.enc')), 'the global store holds the key');
    assert.equal(fs.existsSync(path.join(f.projectBrain, 'config', 'secrets.enc')), false, 'no per-repo store was created');
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test('project-pinned AGENT_DIR and TR_BRAIN cannot redirect the host secret store', () => {
  const f = fixture();
  try {
    const r = run(f, ['set', 'HOST_STORE_FIXTURE_KEY', 'isolated-selector-fixture-value'], {
      AGENT_DIR: path.join(f.project, '.agent'),
      TR_BRAIN: f.projectBrain,
    });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(fs.existsSync(path.join(f.globalBrain, 'config', 'secrets.enc')));
    assert.equal(fs.existsSync(path.join(f.projectBrain, 'config', 'secrets.enc')), false);
  } finally { fs.rmSync(f.root, { recursive: true, force: true }); }
});

test('--project and --layer are refused for secrets', () => {
  const f = fixture();
  try {
    const project = run(f, ['list', '--project']);
    assert.notEqual(project.status, 0);
    assert.match(project.stderr, /one store/);
    const layer = run(f, ['diff-env', '--layer', 'project']);
    assert.notEqual(layer.status, 0);
    assert.match(layer.stderr, /one store/);
    assert.equal(fs.existsSync(path.join(f.projectBrain, 'config', 'secrets.enc')), false);
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test('a production key bound to a repo answers the app-facing name there, and only there', () => {
  const f = fixture();
  try {
    const other = path.join(f.root, 'work', 'other');
    fs.mkdirSync(path.join(other, '.agent', 'skills', 'total-recall'), { recursive: true });
    fs.writeFileSync(path.join(other, '.agent', 'skills', 'total-recall', 'SKILL.md'), '# other\n');
    assert.equal(run(f, ['set', 'SIGNING_KEY', 'developer-value-1111']).status, 0);
    assert.equal(run(f, ['set', 'APP_SIGNING_KEY', 'production-value-2222', '--repo', 'app']).status, 0);
    assert.equal(run(f, ['meta', 'APP_SIGNING_KEY', '--provides', 'SIGNING_KEY']).status, 0);
    const inApp = run(f, ['get', 'SIGNING_KEY', '--json']);
    assert.equal(JSON.parse(inApp.stdout).value, 'production-value-2222');
    const inOther = run({ ...f, project: other }, ['get', 'SIGNING_KEY', '--json']);
    assert.equal(JSON.parse(inOther.stdout).value, 'developer-value-1111');
    const write = run(f, ['set', 'SIGNING_KEY', 'production-rotated-3333']);
    assert.match(write.stdout, /APP_SIGNING_KEY \(provides SIGNING_KEY/);
    assert.equal(JSON.parse(run({ ...f, project: other }, ['get', 'SIGNING_KEY', '--json']).stdout).value, 'developer-value-1111');
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test('meta --unbind removes one binding and leaves the value date alone', () => {
  const f = fixture();
  try {
    assert.equal(run(f, ['set', 'BOUND_KEY', 'bound-value-5555', '--repo', 'app']).status, 0);
    assert.equal(run(f, ['meta', 'BOUND_KEY', '--repo', 'app', '--repo', 'other']).status, 0);
    const before = run(f, ['audit', '--limit', '1']);
    assert.equal(run(f, ['meta', 'BOUND_KEY', '--unbind', 'app']).status, 0, before.stderr);
    const listed = run(f, ['list']).stdout;
    assert.match(listed, /BOUND_KEY[^\n]*repos=other/);
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test('list --json carries bindings and tags but never a value', () => {
  const f = fixture();
  try {
    assert.equal(run(f, ['set', 'TAGGED_KEY', 'tagged-secret-value-7777', '--repo', 'app', '--tags', 'production,billing']).status, 0);
    const out = run(f, ['list', '--json']);
    assert.equal(out.status, 0, out.stderr);
    const row = JSON.parse(out.stdout).keys.find((k) => k.key === 'TAGGED_KEY');
    assert.deepEqual(row.repos, ['app']);
    assert.deepEqual([...row.tags].sort(), ['billing', 'production']);
    assert.doesNotMatch(out.stdout, /tagged-secret-value|7777/);
    assert.equal(row.masked, undefined);
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test('a tags-only meta change keeps the value date', () => {
  const f = fixture();
  try {
    assert.equal(run(f, ['set', 'DATED_KEY', 'dated-value-8888']).status, 0);
    const date = () => JSON.parse(run(f, ['list', '--json']).stdout).keys.find((k) => k.key === 'DATED_KEY').updated_at;
    const first = date();
    assert.equal(run(f, ['meta', 'DATED_KEY', '--tags', 'developer']).status, 0);
    assert.equal(date(), first);
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});
