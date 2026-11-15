import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Every SSH call is answered by this fake: the remote file body, or pm2's process list.
const remote = { file: '', jlist: '[]', writes: [] };
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    spawnSync: (cmd, args, opts) => {
      if (cmd !== 'ssh') return actual.spawnSync(cmd, args, opts);
      const command = args[args.length - 1];
      if (command === 'pm2 jlist') return { status: 0, stdout: `[PM2] noise\n${remote.jlist}`, stderr: '' };
      if (command.startsWith("sh -c 'cat ")) return { status: 0, stdout: remote.file, stderr: '' };
      remote.writes.push(opts?.input);
      return { status: 0, stdout: '', stderr: '' };
    },
  };
});

const { resolveRemoteTargetsPath, parseDotenv, verifyRemote, importFromPm2, addRemoteTarget } =
  await import('../src/secrets-remote-deploy.mjs');
const { setSecret, loadSecrets } = await import('../src/secrets-store.mjs');

describe('secrets-remote-deploy', () => {
  it('resolves remote targets path from brainDir', () => {
    const brainDir = '/mock/brain';
    const result = resolveRemoteTargetsPath(brainDir);
    expect(result).toMatch(/remote-targets\.json$/);
  });
});

describe('parseDotenv', () => {
  it('unquotes values, drops inline comments and counts duplicates with last-wins', () => {
    const env = parseDotenv('A=1\nexport B="two words"\nC=\'x#y\'\nD=plain # note\nA=3\n# A=ignored\n');
    expect(env.get('A')).toEqual({ value: '3', count: 2 });
    expect(env.get('B').value).toBe('two words');
    expect(env.get('C').value).toBe('x#y');
    expect(env.get('D').value).toBe('plain');
    expect(env.has('#')).toBe(false);
  });
});

describe('verifyRemote and importFromPm2', () => {
  let brainDir;
  const prev = { pass: process.env.TR_SECRETS_PASSWORD };
  beforeEach(async () => {
    brainDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-remote-'));
    fs.mkdirSync(path.join(brainDir, 'config'), { recursive: true });
    process.env.TR_SECRETS_PASSWORD = 'test-only-password-for-aes-gcm';
    addRemoteTarget(brainDir, { name: 'prod', host: 'example.invalid', remotePath: '/srv/app', filename: '.env.local' });
    await setSecret(brainDir, 'API_KEY', 'live-new');
    await setSecret(brainDir, 'DB_URL', 'postgres://ok');
    remote.writes = [];
  });
  afterEach(() => {
    fs.rmSync(brainDir, { recursive: true, force: true });
    if (prev.pass === undefined) delete process.env.TR_SECRETS_PASSWORD;
    else process.env.TR_SECRETS_PASSWORD = prev.pass;
  });

  it('reports match, differs, missing and duplicates without returning values', async () => {
    remote.file = 'API_KEY=live-old\nAPI_KEY=live-new\nOTHER=1\n';
    const r = await verifyRemote(brainDir, 'prod', { projectPath: brainDir });
    const byKey = Object.fromEntries(r.rows.map((row) => [row.key, row]));
    expect(byKey.API_KEY).toEqual({ key: 'API_KEY', status: 'match', duplicates: 1 });
    expect(byKey.DB_URL.status).toBe('missing');
    expect(r.remoteOnly).toEqual(['OTHER']);
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).not.toMatch(/live-new|live-old|postgres/);

    remote.file = 'API_KEY="live-new"\nDB_URL=postgres://ok\n';
    expect((await verifyRemote(brainDir, 'prod', { projectPath: brainDir })).ok).toBe(true);
    remote.file = 'API_KEY=live-new\nDB_URL=postgres://stale\n';
    const drift = await verifyRemote(brainDir, 'prod', { projectPath: brainDir, keys: ['DB_URL'] });
    expect(drift.rows).toEqual([{ key: 'DB_URL', status: 'differs', duplicates: 0 }]);
  });

  it('imports only the named keys, keeps conflicts unless asked, and never returns values', async () => {
    remote.jlist = JSON.stringify([
      { name: 'other', pm2_env: { env: { NEW_KEY: 'wrong-app' } } },
      { name: 'web', pm2_env: { env: { NEW_KEY: 'from-pm2', API_KEY: 'pm2-old', DB_URL: 'postgres://ok', UNASKED: 'x' } } },
    ]);
    const dry = await importFromPm2(brainDir, 'prod', { app: 'web', keys: ['NEW_KEY', 'API_KEY', 'DB_URL', 'GONE'] });
    expect(dry.rows).toEqual([
      { key: 'NEW_KEY', status: 'new', applied: false },
      { key: 'API_KEY', status: 'conflict', applied: false },
      { key: 'DB_URL', status: 'same', applied: false },
      { key: 'GONE', status: 'absent', applied: false },
    ]);
    expect((await loadSecrets(brainDir)).NEW_KEY).toBeUndefined();

    const applied = await importFromPm2(brainDir, 'prod', { app: 'web', keys: ['NEW_KEY', 'API_KEY'], apply: true });
    expect(applied.rows.map((row) => row.applied)).toEqual([true, false]);
    let store = await loadSecrets(brainDir);
    expect(store.NEW_KEY).toBe('from-pm2');
    expect(store.API_KEY).toBe('live-new');
    expect(store.UNASKED).toBeUndefined();
    expect(JSON.stringify(applied)).not.toMatch(/from-pm2|pm2-old/);

    await importFromPm2(brainDir, 'prod', { app: 'web', keys: ['API_KEY'], apply: true, overwrite: true });
    store = await loadSecrets(brainDir);
    expect(store.API_KEY).toBe('pm2-old');
  });

  it('refuses an import without an app or an explicit key list', async () => {
    await expect(importFromPm2(brainDir, 'prod', { keys: ['A'] })).rejects.toThrow(/--app/);
    await expect(importFromPm2(brainDir, 'prod', { app: 'web', keys: [] })).rejects.toThrow(/--keys/);
    remote.jlist = '[]';
    await expect(importFromPm2(brainDir, 'prod', { app: 'web', keys: ['A'] })).rejects.toThrow(/not found/);
  });
});
