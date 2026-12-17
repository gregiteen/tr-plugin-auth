import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-gh-login-'));
const leader = vi.hoisted(() => ({ isLeader: false }));

// Host-bound modules are replaced; this spec exercises the real encrypted store.
vi.mock('../src/leader-election.mjs', () => ({ getLeaderInfo: async () => ({ ip: '100.64.0.1', port: 3900 }), isLeader: async () => leader.isLeader }));
vi.mock('../src/mesh-auth.mjs', () => ({ getMeshSyncAuthorization: async () => 'Bearer x' }));
vi.mock('../src/config.mjs', () => ({ brainDir: dir }));
vi.mock('../src/throttled-fetch.mjs', () => ({ throttledFetch: async () => ({ ok: false, status: 500 }) }));
vi.mock('../src/logger.mjs', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() } }));

process.env.TR_SECRETS_PASSWORD = 'test-master-password';
const { adoptGithubLogin, githubLoginStatus, projectLogins, useStoreGithubLogin } = await import('../src/secrets-sync.mjs');
const { loadSecrets, readSecretAudit, saveSecrets, ensureMeta, META_KEY } = await import('../src/secrets-store.mjs');
const { tokenFingerprint: fp } = await import('../src/login-projections.mjs');
const { runGhLogin } = await import('../src/cli-gh-login.mjs');
const { logger } = await import('../src/logger.mjs');

const STORED = 'gho_storedtoken0000000000000';
const LOCAL = 'gho_localtokenfromrefresh000';
const BASE = 'gist, read:org, repo';

const apiResponse = (login, scopes) => `HTTP/2.0 200 OK\r\nX-Oauth-Scopes: ${scopes}\r\n\r\n{"login":"${login}"}`;

function fakeGh({ current, scopes = { [LOCAL]: `${BASE}, workflow`, [STORED]: BASE }, logins = {}, rejected = [] } = {}) {
  const calls = [];
  const state = { current };
  const run = async (cmd, args, input, env) => {
    calls.push({ cmd, args: args.join(' '), input, env });
    if (cmd === 'total-recall') return { ok: true, code: 0, stdout: '[]', stderr: '' };
    if (args[1] === 'token') return state.current ? { ok: true, code: 0, stdout: `${state.current}\n`, stderr: '' } : { ok: false, code: 1, stdout: '', stderr: 'no oauth token found for github.com' };
    if (args[0] === 'api') {
      if (rejected.includes(env.GH_TOKEN)) return { ok: false, code: 1, stdout: 'HTTP/2.0 401 Unauthorized\r\n\r\n{"message":"Bad credentials"}', stderr: '' };
      return { ok: true, code: 0, stdout: apiResponse(logins[env.GH_TOKEN] || 'gregiteen', scopes[env.GH_TOKEN] ?? BASE), stderr: '' };
    }
    if (args[1] === 'login') state.current = input;
    return { ok: true, code: 0, stdout: '', stderr: '' };
  };
  return { run, calls, state, alerts: () => calls.filter((c) => c.cmd === 'total-recall'), signedIn: () => calls.some((c) => c.args.startsWith('auth login')) };
}

/** The leader's side of a follower's sync, serving whatever `leaderStore` holds. */
function leaderFetch(leaderStore) {
  return async (url) => {
    const u = String(url);
    if (u.endsWith('/api/secrets/mesh')) return { ok: true, status: 200, json: async () => ({ keys: Object.keys(leaderStore) }) };
    const key = decodeURIComponent(u.split('/api/secrets/mesh/')[1]);
    return { ok: true, status: 200, json: async () => ({ value: leaderStore[key] }) };
  };
}

const audit = () => readSecretAudit(dir, { limit: 50 });
const record = async () => (await loadSecrets(dir))[META_KEY]?.login_projections?.gh;
const sinceStart = (rows, start) => rows.slice(start);

describe('the sync and a changed gh login', () => {
  let auditStart;
  beforeEach(async () => {
    vi.clearAllMocks();
    leader.isLeader = false;
    const previous = await loadSecrets(dir);
    for (const key of Object.keys(previous)) delete previous[key];
    await saveSecrets(dir, ensureMeta(Object.assign(previous, { github_token: STORED, OTHER: 'keep-me' })));
    auditStart = audit().length;
  });

  it('remembers the pair when gh is in step, and writes the store only once', async () => {
    const gh = fakeGh({ current: STORED });
    await projectLogins({ dir, run: gh.run });
    const saved = await record();
    expect(saved).toMatchObject({ store: fp(STORED), gh: fp(STORED) });
    const at = saved.at;
    await projectLogins({ dir, run: gh.run });
    expect((await record()).at).toBe(at);
  });

  it('keeps a refreshed login across sync cycles, and reports it exactly once', async () => {
    await projectLogins({ dir, run: fakeGh({ current: STORED }).run });
    const gh = fakeGh({ current: LOCAL });
    const start = audit().length;

    for (let cycle = 0; cycle < 3; cycle += 1) {
      const { github } = await projectLogins({ dir, run: gh.run });
      expect(github.status).toBe('diverged');
    }

    expect(gh.state.current).toBe(LOCAL);
    expect(gh.signedIn()).toBe(false);
    const kept = sinceStart(audit(), start).filter((row) => row.action === 'login_projection_kept');
    expect(kept).toHaveLength(1);
    expect(kept[0].key).toBe('gh differs from github_token (adds workflow)');
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(gh.alerts()).toHaveLength(1);
    expect(gh.alerts()[0].args).toContain('--channels os');
    expect(gh.alerts()[0].args).toContain(`gh-login-kept-${fp(LOCAL).slice(0, 12)}`);
  });

  it('keeps a same-scope refresh long enough to adopt it, across sync cycles', async () => {
    await projectLogins({ dir, run: fakeGh({ current: STORED }).run });
    const gh = fakeGh({ current: LOCAL, scopes: { [LOCAL]: BASE, [STORED]: BASE } });
    const start = audit().length;
    for (let cycle = 0; cycle < 3; cycle += 1) await projectLogins({ dir, run: gh.run });
    expect(gh.state.current).toBe(LOCAL);
    expect(gh.signedIn()).toBe(false);
    const kept = sinceStart(audit(), start).filter((row) => row.action === 'login_projection_kept');
    expect(kept.map((row) => row.key)).toEqual(['gh differs from github_token (a new token with the same scopes)']);
  });

  it('never sends a token to the audit log, the daemon log or an alert', async () => {
    const gh = fakeGh({ current: LOCAL });
    await projectLogins({ dir, run: gh.run });
    const seen = JSON.stringify([audit(), logger.warn.mock.calls, gh.alerts().map((c) => c.args), await record()]);
    expect(seen).not.toContain(LOCAL);
    expect(seen).not.toContain(STORED);
  });

  it('lands a rotation from the leader on the next cycle, over a known local login, and says so', async () => {
    await projectLogins({ dir, run: fakeGh({ current: STORED }).run });
    const gh = fakeGh({ current: LOCAL });
    await projectLogins({ dir, run: gh.run });

    const secrets = await loadSecrets(dir);
    secrets.github_token = 'gho_rotatedonleader000000000';
    await saveSecrets(dir, secrets);
    const start = audit().length;
    const { github } = await projectLogins({ dir, run: gh.run });

    expect(github).toMatchObject({ status: 'logged-in', reason: 'rotation', replaced: { added: ['workflow'] } });
    expect(gh.state.current).toBe('gho_rotatedonleader000000000');
    expect(sinceStart(audit(), start).map((row) => row.key)).toContain('github_token -> gh (rotation)');
    expect(logger.warn).toHaveBeenLastCalledWith('secrets-sync', expect.stringContaining('replaced'));
    expect(gh.alerts().at(-1).args).toContain('gh-login-replaced-');
  });

  it('leaves other secrets alone when it saves the record', async () => {
    await projectLogins({ dir, run: fakeGh({ current: LOCAL }).run });
    expect(await loadSecrets(dir)).toMatchObject({ github_token: STORED, OTHER: 'keep-me' });
  });
});

describe('auth secret gh-login', () => {
  beforeEach(async () => {
    leader.isLeader = false;
    const previous = await loadSecrets(dir);
    for (const key of Object.keys(previous)) delete previous[key];
    await saveSecrets(dir, ensureMeta(Object.assign(previous, { github_token: STORED })));
  });

  it('status changes nothing', async () => {
    const gh = fakeGh({ current: LOCAL });
    const before = fs.readFileSync(path.join(dir, 'config', 'secrets.enc'));
    expect(await githubLoginStatus({ dir, run: gh.run })).toMatchObject({ state: 'diverged', added: ['workflow'] });
    expect(gh.signedIn()).toBe(false);
    expect(fs.readFileSync(path.join(dir, 'config', 'secrets.enc')).equals(before)).toBe(true);
  });

  it('use-store only plans until told to, then records the pair so the login stays', async () => {
    const gh = fakeGh({ current: LOCAL });
    expect(await useStoreGithubLogin({ dir, run: gh.run })).toMatchObject({ planned: true, state: 'diverged' });
    expect(gh.signedIn()).toBe(false);

    expect(await useStoreGithubLogin({ dir, yes: true, run: gh.run })).toMatchObject({ ok: true, changed: true });
    expect(gh.state.current).toBe(STORED);
    expect(await record()).toMatchObject({ store: fp(STORED), gh: fp(STORED) });
    expect((await projectLogins({ dir, run: gh.run })).github.status).toBe('current');
  });

  describe('adopt', () => {
    function mesh(leaderStore, { rotateOk = true, loginOk = true } = {}) {
      const commands = [];
      const exec = async (target, command, options) => {
        commands.push({ target, command, input: options?.input });
        if (command.includes('secret rotate')) {
          if (!rotateOk) return { success: false, stderr: `refused ${options.input}` };
          leaderStore.github_token = options.input;
          return { success: true, stdout: '', stderr: '' };
        }
        return { success: loginOk, stdout: '', stderr: loginOk ? '' : 'keyring locked' };
      };
      return { exec, commands };
    }
    const fetchFrom = (leaderStore) => {
      const real = globalThis.fetch;
      globalThis.fetch = leaderFetch(leaderStore);
      return () => { globalThis.fetch = real; };
    };

    it('shows the scope change and writes nothing without --yes', async () => {
      const gh = fakeGh({ current: LOCAL });
      const { exec, commands } = mesh({ github_token: STORED });
      const plan = await adoptGithubLogin({ dir, run: gh.run, exec });
      expect(plan).toMatchObject({ ok: true, planned: true, key: 'github_token', target: '100.64.0.1', added: ['workflow'], removed: [] });
      expect(commands).toHaveLength(0);
      expect((await loadSecrets(dir)).github_token).toBe(STORED);
      expect(JSON.stringify(plan)).not.toContain(LOCAL);
    });

    it('writes to the leader by stdin, proves it came back, signs the leader in and stays in step', async () => {
      const leaderStore = { github_token: STORED };
      const restore = fetchFrom(leaderStore);
      try {
        const gh = fakeGh({ current: LOCAL });
        const { exec, commands } = mesh(leaderStore);
        const result = await adoptGithubLogin({ dir, yes: true, run: gh.run, exec });
        expect(result).toMatchObject({ ok: true, adopted: true, leader_gh: 'signed-in', added: ['workflow'] });
        expect(commands.map((c) => c.input)).toEqual([LOCAL, LOCAL]);
        for (const { command } of commands) expect(command).not.toContain(LOCAL);
        expect((await loadSecrets(dir)).github_token).toBe(LOCAL);
        expect(audit().at(-1)).toMatchObject({ action: 'login_adopted', key: 'gh -> github_token (adds workflow)' });
        expect((await projectLogins({ dir, run: gh.run })).github.status).toBe('current');
      } finally {
        restore();
      }
    });

    it('on the leader saves to this store, with no mesh involved', async () => {
      leader.isLeader = true;
      const gh = fakeGh({ current: LOCAL });
      const { exec, commands } = mesh({});
      expect(await adoptGithubLogin({ dir, yes: true, run: gh.run, exec })).toMatchObject({ ok: true, adopted: true, target: 'this machine' });
      expect(commands).toHaveLength(0);
      expect((await loadSecrets(dir)).github_token).toBe(LOCAL);
    });

    it('reports a leader that refuses, and changes nothing here', async () => {
      const leaderStore = { github_token: STORED };
      const restore = fetchFrom(leaderStore);
      try {
        const gh = fakeGh({ current: LOCAL });
        const { exec } = mesh(leaderStore, { rotateOk: false });
        const failure = await adoptGithubLogin({ dir, yes: true, run: gh.run, exec }).catch((err) => err);
        expect(failure.message).toContain('did not take the token');
        expect(failure.message).not.toContain(LOCAL);
        expect((await loadSecrets(dir)).github_token).toBe(STORED);
      } finally {
        restore();
      }
    });

    it('refuses before touching the leader when this machine holds no grant for the key', async () => {
      const restore = fetchFrom({ SOME_OTHER_KEY: 'x' });
      try {
        const gh = fakeGh({ current: LOCAL });
        const { exec, commands } = mesh({ github_token: STORED });
        await expect(adoptGithubLogin({ dir, yes: true, run: gh.run, exec })).rejects.toThrow('no grant');
        expect(commands).toHaveLength(0);
      } finally {
        restore();
      }
    });

    it('fails when the token does not come back through the sync, and leaves the old one working', async () => {
      const restore = fetchFrom({ github_token: STORED });
      try {
        const fetchImpl = vi.fn();
        const gh = fakeGh({ current: LOCAL });
        const exec = async () => ({ success: true, stdout: '', stderr: '' });
        const failure = await adoptGithubLogin({ dir, yes: true, revokeOld: true, run: gh.run, exec, fetchImpl }).catch((err) => err);
        expect(failure.message).toContain('did not get it back');
        expect(fetchImpl).not.toHaveBeenCalled();
      } finally {
        restore();
      }
    });

    it('--revoke-old ends the previous token only after the new one is everywhere, and checks the new one still works', async () => {
      const leaderStore = { github_token: STORED };
      const restore = fetchFrom(leaderStore);
      try {
        const gh = fakeGh({ current: LOCAL });
        const { exec } = mesh(leaderStore);
        const fetchImpl = vi.fn(async () => ({ status: 202 }));
        // GitHub starts rejecting the old token once the revoke request has gone out.
        const run = (cmd, args, input, env) => {
          if (args[0] === 'api' && env.GH_TOKEN === STORED && fetchImpl.mock.calls.length) return Promise.resolve({ ok: false, code: 1, stdout: 'HTTP/2.0 401 Unauthorized\r\n\r\n{}', stderr: '' });
          return gh.run(cmd, args, input, env);
        };
        const result = await adoptGithubLogin({ dir, yes: true, revokeOld: true, run, exec, fetchImpl, sleep: async () => {} });
        expect(result).toMatchObject({ ok: true, revocation: { revoked: true, new_token_works: true, request_status: 202 } });
        expect(JSON.parse(fetchImpl.mock.calls[0][1].body)).toEqual({ credentials: [STORED] });
      } finally {
        restore();
      }
    });

    it("--revoke-old keeps the old token when the leader's gh still needs it", async () => {
      const leaderStore = { github_token: STORED };
      const restore = fetchFrom(leaderStore);
      try {
        const gh = fakeGh({ current: LOCAL });
        const { exec } = mesh(leaderStore, { loginOk: false });
        const fetchImpl = vi.fn();
        const result = await adoptGithubLogin({ dir, yes: true, revokeOld: true, run: gh.run, exec, fetchImpl });
        expect(result).toMatchObject({ ok: false, adopted: true, leader_gh: 'failed', revocation: { revoked: false } });
        expect(fetchImpl).not.toHaveBeenCalled();
      } finally {
        restore();
      }
    });

    it('refuses a token for another account, and a token GitHub rejects', async () => {
      const other = fakeGh({ current: LOCAL, logins: { [LOCAL]: 'someone-else' } });
      await expect(adoptGithubLogin({ dir, yes: true, run: other.run })).rejects.toThrow('someone-else');
      const dead = fakeGh({ current: LOCAL, rejected: [LOCAL] });
      await expect(adoptGithubLogin({ dir, yes: true, run: dead.run })).rejects.toThrow('rejects');
      expect((await loadSecrets(dir)).github_token).toBe(STORED);
    });

    it('replaces a dead stored token without claiming a scope change or revoking anything', async () => {
      const leaderStore = { github_token: STORED };
      const restore = fetchFrom(leaderStore);
      try {
        const gh = fakeGh({ current: LOCAL, scopes: { [LOCAL]: BASE }, rejected: [STORED] });
        const { exec } = mesh(leaderStore);
        const fetchImpl = vi.fn();
        const result = await adoptGithubLogin({ dir, yes: true, revokeOld: true, run: gh.run, exec, fetchImpl });
        expect(result).toMatchObject({ ok: true, adopted: true, added: [], removed: [], store: { state: 'rejected' } });
        expect(result.revocation).toBeUndefined();
        expect(fetchImpl).not.toHaveBeenCalled();
        expect(audit().at(-1)).toMatchObject({ action: 'login_adopted', key: 'gh -> github_token' });
        expect((await loadSecrets(dir)).github_token).toBe(LOCAL);
      } finally {
        restore();
      }
    });

    it('has nothing to do when gh already uses the stored token', async () => {
      expect(await adoptGithubLogin({ dir, run: fakeGh({ current: STORED }).run })).toMatchObject({ ok: true, adopted: false, state: 'same' });
    });
  });

  describe('the command line', () => {
    it('refuses an unknown option or a stray argument before doing anything', async () => {
      const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        expect(await runGhLogin(dir, { key: 'adopt', unknownOption: '--force' })).toBe(1);
        expect(errors).toHaveBeenLastCalledWith(expect.stringContaining('--force'));
        expect(await runGhLogin(dir, { key: 'status', value: 'stray' })).toBe(1);
        expect(await runGhLogin(dir, { key: 'nonsense' })).toBe(1);
        expect(await runGhLogin(dir, {})).toBe(1);
      } finally {
        errors.mockRestore();
      }
    });
  });
});
