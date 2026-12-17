import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-codex-sync-'));
const leader = vi.hoisted(() => ({ isLeader: false }));

// Host-bound modules are replaced; this spec exercises the real encrypted store and real files.
vi.mock('../src/leader-election.mjs', () => ({ getLeaderInfo: async () => ({ ip: '100.64.0.1', port: 3900 }), isLeader: async () => leader.isLeader }));
vi.mock('../src/mesh-auth.mjs', () => ({ getMeshSyncAuthorization: async () => 'Bearer x' }));
vi.mock('../src/config.mjs', () => ({ brainDir: dir }));
vi.mock('../src/throttled-fetch.mjs', () => ({ throttledFetch: async () => ({ ok: false, status: 500 }) }));
vi.mock('../src/logger.mjs', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() } }));

process.env.TR_SECRETS_PASSWORD = 'test-master-password';
const {
  acceptCodexLogin, adoptCodexLogin, codexLoginStatus, projectCodexLogins, refreshStoredCodexLogin, sendCodexLoginToLeader, setCodexHome, syncCodexLogin,
} = await import('../src/secrets-sync.mjs');
const { loadSecrets, readSecretAudit, saveSecrets, ensureMeta, META_KEY } = await import('../src/secrets-store.mjs');
const { logger } = await import('../src/logger.mjs');

const DAY = 24 * 60 * 60 * 1000;
const jwt = (claims) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;
function codexAuth({ account = 'acct-1', refresh, lastRefresh }) {
  const t = Date.parse(lastRefresh);
  return JSON.stringify({
    auth_mode: 'chatgpt',
    OPENAI_API_KEY: null,
    tokens: { id_token: jwt({}), access_token: jwt({ iat: t / 1000, exp: (t + 10 * DAY) / 1000 }), refresh_token: refresh, oauth_provenance: { issuer: 'https://auth.openai.com', client_id: 'app_x' }, account_id: account },
    last_refresh: lastRefresh,
  }, null, 2);
}
const OLD = codexAuth({ refresh: 'rt-old-secret', lastRefresh: '2026-11-20T00:00:00Z' });
const NEW = codexAuth({ refresh: 'rt-new-secret', lastRefresh: '2026-11-28T00:00:00Z' });

let home;
let extra;
const env = () => ({ CODEX_HOME: home });
const readHome = (h) => fs.readFileSync(path.join(h, 'auth.json'), 'utf8');
const audit = () => readSecretAudit(dir, { limit: 100 });
const noRun = async () => ({ ok: true, code: 0, stdout: '', stderr: '' });

/** The leader, reached over the mesh: runs `codex-login accept` against its own store object. */
function fakeLeader(leaderStore) {
  const calls = [];
  const exec = async (ip, command, { input }) => {
    calls.push({ ip, command, input });
    const incoming = JSON.parse(input);
    const current = leaderStore.codex_auth_json ? JSON.parse(leaderStore.codex_auth_json) : null;
    const newer = !current || Date.parse(incoming.last_refresh) > Date.parse(current.last_refresh);
    if (newer) leaderStore.codex_auth_json = input;
    return { success: true, stdout: JSON.stringify({ ok: newer, accepted: newer, state: newer ? 'newer' : 'store-newer' }), stderr: '' };
  };
  const fetchImpl = async (url) => {
    const u = String(url);
    if (u.endsWith('/api/secrets/mesh')) return { ok: true, status: 200, json: async () => ({ keys: Object.keys(leaderStore) }) };
    const key = decodeURIComponent(u.split('/api/secrets/mesh/')[1]);
    return { ok: true, status: 200, json: async () => ({ value: leaderStore[key] }) };
  };
  return { exec, fetchImpl, calls };
}

beforeEach(async () => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  leader.isLeader = false;
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-codex-home-'));
  extra = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tr-codex-agent-')), '.codex');
  const previous = await loadSecrets(dir);
  for (const key of Object.keys(previous)) delete previous[key];
  await saveSecrets(dir, ensureMeta(Object.assign(previous, { codex_auth_json: OLD, OTHER: 'keep-me' })));
});

describe('Codex login projection in the sync', () => {
  it('writes the store copy to CODEX_HOME and every registered home, and records fingerprints only', async () => {
    await setCodexHome({ dir, home: extra });
    const { homes } = await projectCodexLogins({ dir, run: noRun, env: env() });
    expect(homes.map((h) => h.status)).toEqual(['written', 'written']);
    expect(readHome(home)).toBe(OLD);
    expect(readHome(extra)).toBe(OLD);
    expect(fs.statSync(path.join(extra, 'auth.json')).mode & 0o777).toBe(0o600);
    const record = (await loadSecrets(dir))[META_KEY].login_projections.codex;
    expect(Object.keys(record)).toEqual([home, extra]);
    expect(JSON.stringify([record, audit()])).not.toContain('rt-old-secret');
    // A second pass changes nothing.
    const again = await projectCodexLogins({ dir, run: noRun, env: env() });
    expect(again.homes.map((h) => h.status)).toEqual(['current', 'current']);
  });

  it('follower: sends a newer local refresh to the leader, syncs it back, then signs in every home', async () => {
    await setCodexHome({ dir, home: extra });
    fs.writeFileSync(path.join(home, 'auth.json'), NEW, { mode: 0o600 });
    const leaderStore = { codex_auth_json: OLD };
    const remote = fakeLeader(leaderStore);
    vi.stubGlobal('fetch', remote.fetchImpl);

    const result = await projectCodexLogins({ dir, run: noRun, exec: remote.exec, env: env() });

    expect(remote.calls).toHaveLength(1);
    expect(remote.calls[0].command).toBe('total-recall auth secret codex-login accept --json');
    expect(remote.calls[0].ip).toBe('100.64.0.1');
    expect(leaderStore.codex_auth_json).toBe(NEW);
    expect(result.written_back).toMatchObject({ accepted: true, synced: true });
    expect((await loadSecrets(dir)).codex_auth_json).toBe(NEW);
    expect(readHome(home)).toBe(NEW);
    expect(readHome(extra)).toBe(NEW);
    expect(audit().map((r) => r.action)).toContain('login_written_back');
    expect(JSON.stringify([audit(), logger.warn.mock.calls, logger.error.mock.calls])).not.toContain('rt-new-secret');
  });

  it('follower: a leader holding a newer refresh refuses, and the local file is kept', async () => {
    const NEWEST = codexAuth({ refresh: 'rt-newest', lastRefresh: '2026-12-01T00:00:00Z' });
    fs.writeFileSync(path.join(home, 'auth.json'), NEW, { mode: 0o600 });
    const remote = fakeLeader({ codex_auth_json: NEWEST });
    const result = await projectCodexLogins({ dir, run: noRun, exec: remote.exec, env: env() });
    expect(result.written_back).toMatchObject({ accepted: false, state: 'store-newer' });
    expect(readHome(home)).toBe(NEW);
  });

  it('leader: takes a newer home into its own store without the mesh', async () => {
    leader.isLeader = true;
    fs.writeFileSync(path.join(home, 'auth.json'), NEW, { mode: 0o600 });
    const exec = vi.fn();
    const result = await projectCodexLogins({ dir, run: noRun, exec, env: env() });
    expect(exec).not.toHaveBeenCalled();
    expect(result.written_back).toMatchObject({ accepted: true, target: 'this machine' });
    expect((await loadSecrets(dir)).codex_auth_json).toBe(NEW);
  });

  it('reports a different account once, and never overwrites it', async () => {
    const OTHER_ACCOUNT = codexAuth({ account: 'acct-2', refresh: 'rt-b', lastRefresh: '2026-11-01T00:00:00Z' });
    fs.writeFileSync(path.join(home, 'auth.json'), OTHER_ACCOUNT, { mode: 0o600 });
    const alerts = [];
    const run = async (cmd, args) => { if (cmd === 'total-recall') alerts.push(args.join(' ')); return { ok: true, code: 0, stdout: '', stderr: '' }; };
    for (let i = 0; i < 3; i += 1) await projectCodexLogins({ dir, run, env: env() });
    expect(readHome(home)).toBe(OTHER_ACCOUNT);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toContain('codex-login-kept-');
  });
});

describe('acceptCodexLogin (the leader-side write)', () => {
  it('takes only a strictly newer login of the same account', async () => {
    expect(await acceptCodexLogin({ dir, text: NEW })).toMatchObject({ accepted: true, state: 'newer' });
    expect(await acceptCodexLogin({ dir, text: OLD })).toMatchObject({ ok: false, accepted: false, state: 'store-newer' });
    expect(await acceptCodexLogin({ dir, text: NEW })).toMatchObject({ ok: true, accepted: false, state: 'same' });
    expect((await loadSecrets(dir)).codex_auth_json).toBe(NEW);
  });

  it('refuses another account unless forced, and anything that is not a ChatGPT login', async () => {
    const B = codexAuth({ account: 'acct-2', refresh: 'rt-b', lastRefresh: '2026-12-01T00:00:00Z' });
    expect(await acceptCodexLogin({ dir, text: B })).toMatchObject({ accepted: false, state: 'different-account' });
    expect(await acceptCodexLogin({ dir, text: B, force: true })).toMatchObject({ accepted: true });
    expect(await acceptCodexLogin({ dir, text: '{"OPENAI_API_KEY":"sk-x"}' })).toMatchObject({ accepted: false, state: 'not-chatgpt' });
  });

  it('creates the key when the store holds none', async () => {
    const previous = await loadSecrets(dir);
    for (const key of Object.keys(previous)) delete previous[key];
    await saveSecrets(dir, ensureMeta(Object.assign(previous, { OTHER: 'keep-me' })));
    expect(await acceptCodexLogin({ dir, text: NEW })).toMatchObject({ accepted: true, state: 'first' });
    expect(await loadSecrets(dir)).toMatchObject({ codex_auth_json: NEW, OTHER: 'keep-me' });
  });
});

describe('refreshStoredCodexLogin (the leader keeps nodes away from Codex\'s own refresh)', () => {
  const now = () => new Date('2026-11-28T00:00:00Z'); // OLD expires 11-30: due

  it('does nothing on a follower or before it is due', async () => {
    expect(await refreshStoredCodexLogin({ dir, leader: false })).toMatchObject({ state: 'not-leader' });
    const fetchImpl = vi.fn();
    expect(await refreshStoredCodexLogin({ dir, leader: true, fetchImpl, now: () => new Date('2026-11-21T00:00:00Z') })).toMatchObject({ refreshed: false, state: 'not-due' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('refreshes when due and stores the result through the same accept path', async () => {
    const fetchImpl = async () => ({ ok: true, status: 200, json: async () => ({ access_token: jwt({ exp: Date.parse('2026-12-08T00:00:00Z') / 1000 }), refresh_token: 'rt-refreshed' }) });
    const result = await refreshStoredCodexLogin({ dir, leader: true, fetchImpl, now });
    expect(result).toMatchObject({ ok: true, refreshed: true, state: 'refreshed' });
    const stored = JSON.parse((await loadSecrets(dir)).codex_auth_json);
    expect(stored.tokens.refresh_token).toBe('rt-refreshed');
    expect(stored.last_refresh).toBe('2026-11-28T00:00:00.000Z');
    expect(JSON.stringify([result, audit()])).not.toMatch(/rt-refreshed|rt-old-secret/);
  });

  it('serializes overlapping refresh and write-back from an independent process', async () => {
    let releaseRefresh;
    let markStarted;
    const refreshCanFinish = new Promise(resolve => { releaseRefresh = resolve; });
    const refreshStarted = new Promise(resolve => { markStarted = resolve; });
    const fetchImpl = vi.fn(async () => {
      markStarted();
      await refreshCanFinish;
      return { ok: true, status: 200, json: async () => ({ access_token: jwt({ exp: Date.parse('2026-12-08T00:00:00Z') / 1000 }), refresh_token: 'rt-locked-refresh' }) };
    });
    const options = { dir, leader: true, fetchImpl, now: () => new Date('2026-11-29T00:00:00Z') };
    const first = refreshStoredCodexLogin({ ...options, force: true });
    await Promise.race([refreshStarted, first.then(() => { throw new Error('Refresh ended before the exchange.'); })]);
    const second = refreshStoredCodexLogin(options);
    const childSource = `
      import fs from 'node:fs';
      const { acceptCodexLogin } = await import(${JSON.stringify(new URL('../src/secrets-sync.mjs', import.meta.url).href)});
      const attempt = acceptCodexLogin({ dir: process.argv[1], text: fs.readFileSync(0, 'utf8') });
      process.send('attempting');
      const result = await attempt;
      process.exitCode = result.state === 'store-newer' ? 0 : 1;
      process.disconnect();
    `;
    const child = spawn(process.execPath, ['--input-type=module', '--eval', childSource, dir], { stdio: ['pipe', 'ignore', 'ignore', 'ipc'] });
    const closed = once(child, 'close');
    let childWasWaiting;
    try {
      const started = once(child, 'message');
      child.stdin.end(NEW);
      await Promise.race([started, closed.then(() => { throw new Error('Write-back process exited before its attempt.'); })]);
      childWasWaiting = child.exitCode === null;
    } finally {
      releaseRefresh();
    }
    const [fresh, redundant, [childCode]] = await Promise.all([first, second, closed]);
    expect(childWasWaiting).toBe(true);
    expect(childCode).toBe(0);
    expect(fresh).toMatchObject({ state: 'refreshed' });
    expect(redundant).toMatchObject({ state: 'not-due' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(JSON.parse((await loadSecrets(dir)).codex_auth_json).last_refresh).toBe('2026-11-29T00:00:00.000Z');
  });

  it('alerts once the stored login can no longer be refreshed, and keeps it', async () => {
    const alerts = [];
    const run = async (cmd, args) => { alerts.push(args.join(' ')); return { ok: true, code: 0, stdout: '', stderr: '' }; };
    const fetchImpl = async () => ({ ok: false, status: 401, json: async () => ({ error: { code: 'refresh_token_reused' } }) });
    expect(await refreshStoredCodexLogin({ dir, leader: true, fetchImpl, run, now })).toMatchObject({ ok: false, state: 'rejected' });
    expect(alerts[0]).toContain('codex-login-refresh-failed-');
    expect((await loadSecrets(dir)).codex_auth_json).toBe(OLD);
  });

  it('audits the refresh failure without a provider-supplied error code', async () => {
    const fetchImpl = async () => ({ ok: false, status: 400, json: async () => ({ error: { code: 'rt-old-secret' } }) });
    const result = await refreshStoredCodexLogin({ dir, leader: true, fetchImpl, now });
    expect(result).toMatchObject({ ok: false, refreshed: false });
    const rows = audit();
    expect(rows).toContainEqual(expect.objectContaining({ action: 'login_refresh_failed', key: expect.stringMatching(/: 400\)$/) }));
    expect(JSON.stringify([rows, result])).not.toContain('rt-old-secret');
  });
});

describe('operator commands', () => {
  it('status compares every home without changing anything', async () => {
    fs.writeFileSync(path.join(home, 'auth.json'), NEW, { mode: 0o600 });
    const before = readHome(home);
    const status = await codexLoginStatus({ dir, env: env() });
    expect(status.homes[0]).toMatchObject({ home, state: 'node-newer' });
    expect(readHome(home)).toBe(before);
    expect(JSON.stringify(status)).not.toMatch(/rt-new-secret|rt-old-secret/);
  });

  it('adopt plans unless --yes, then writes through the leader', async () => {
    fs.writeFileSync(path.join(home, 'auth.json'), NEW, { mode: 0o600 });
    const leaderStore = { codex_auth_json: OLD };
    const remote = fakeLeader(leaderStore);
    vi.stubGlobal('fetch', remote.fetchImpl);
    const plan = await adoptCodexLogin({ dir, env: env(), exec: remote.exec, leader: false });
    expect(plan).toMatchObject({ planned: true, order: 'a-newer', target: '100.64.0.1' });
    expect(remote.calls).toHaveLength(0);
    const done = await adoptCodexLogin({ dir, env: env(), exec: remote.exec, leader: false, yes: true });
    expect(done).toMatchObject({ ok: true, adopted: true });
    expect(leaderStore.codex_auth_json).toBe(NEW);
    expect((await loadSecrets(dir)).codex_auth_json).toBe(NEW);
  });

  it('sync on the leader refreshes when due, then projects', async () => {
    leader.isLeader = true;
    vi.useFakeTimers({ now: new Date('2026-11-21T00:00:00Z'), toFake: ['Date'] });
    try {
      const result = await syncCodexLogin({ dir, run: noRun, env: env(), fetchImpl: vi.fn() });
      expect(result).toMatchObject({ ok: true, leader: true, refresh: { state: 'not-due' } });
      expect(result.homes[0].status).toBe('written');
    } finally { vi.useRealTimers(); }
  });

  it('sendCodexLoginToLeader reports a silent leader instead of claiming success', async () => {
    const exec = async () => ({ success: false, stdout: '', stderr: 'rt-new-secret' });
    const result = await sendCodexLoginToLeader({ dir, text: NEW, exec, leader: false });
    expect(result).toMatchObject({ ok: false, accepted: false, state: 'leader-failed' });
    expect(JSON.stringify(result)).not.toContain('rt-new-secret');
  });

  it('home-add refuses a relative path or a missing parent', async () => {
    await expect(setCodexHome({ dir, home: 'relative/.codex' })).rejects.toThrow(/absolute/);
    await expect(setCodexHome({ dir, home: '/nonexistent-tr-test/x/.codex' })).rejects.toThrow(/does not exist/);
  });
});
