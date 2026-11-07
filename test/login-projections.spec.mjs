import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  defaultRun,
  inspectGithubLogin,
  probeGithubToken,
  projectGithubLogin,
  revokeGithubToken,
  tokenFingerprint,
} from '../src/login-projections.mjs';

const TOKEN = 'ghp_exampletoken1234567890';
const LOCAL = 'gho_localtokenfromrefresh000';
const BASE_SCOPES = 'gist, read:org, repo';

/** What `gh api --include user` prints, CRLF and all. Shape checked against gh 2.89.0. */
const apiResponse = (login, scopes) => `HTTP/2.0 200 OK\r\nAccess-Control-Allow-Origin: *\r\nX-Accepted-Oauth-Scopes: \r\nX-Oauth-Scopes: ${scopes}\r\n\r\n{"login":"${login}","id":1}`;
const REJECTED = 'HTTP/2.0 401 Unauthorized\r\nContent-Length: 80\r\n\r\n{"message":"Bad credentials","status":"401"}';

/**
 * A fake `gh`. `tokens` maps each token to what GitHub says about it:
 * { login, scopes } | 'rejected' | 'offline'. Records calls so a test can prove what was not done.
 */
function fakeGh({ current, tokens = {}, loginOk = true, ghMissing = false, tokenError } = {}) {
  const calls = [];
  const state = { current };
  const run = async (cmd, args, input, env) => {
    calls.push({ cmd, args: args.join(' '), input, env });
    if (ghMissing) return { ok: false, code: 'ENOENT', stdout: '', stderr: '' };
    if (args[1] === 'token') {
      if (tokenError) return { ok: false, code: 1, stdout: '', stderr: tokenError };
      return state.current ? { ok: true, code: 0, stdout: `${state.current}\n`, stderr: '' } : { ok: false, code: 1, stdout: '', stderr: 'no oauth token found for github.com\n' };
    }
    if (args[0] === 'api') {
      const answer = tokens[env.GH_TOKEN] ?? { login: 'gregiteen', scopes: BASE_SCOPES };
      if (answer === 'offline') return { ok: false, code: 1, stdout: '', stderr: 'dial tcp: connection refused' };
      if (answer === 'rejected') return { ok: false, code: 1, stdout: REJECTED, stderr: 'gh: Bad credentials (HTTP 401)' };
      return { ok: true, code: 0, stdout: apiResponse(answer.login, answer.scopes), stderr: '' };
    }
    if (args[1] === 'login') {
      if (!loginOk) return { ok: false, code: 1, stdout: '', stderr: `error validating token ${TOKEN}: missing scope` };
      state.current = input;
      return { ok: true, code: 0, stdout: '', stderr: '' };
    }
    return { ok: true, code: 0, stdout: '', stderr: '' };
  };
  const signedIn = () => calls.some((c) => c.args.startsWith('auth login'));
  return { run, calls, state, signedIn };
}

const fp = tokenFingerprint;
const inStep = (token) => ({ store: fp(token), gh: fp(token) });
const WIDER = { [LOCAL]: { login: 'gregiteen', scopes: `${BASE_SCOPES}, workflow` }, [TOKEN]: { login: 'gregiteen', scopes: BASE_SCOPES } };

describe('gh login from github_token', () => {
  it('does nothing without a token', async () => {
    const { run, calls } = fakeGh();
    expect(await projectGithubLogin({ token: '', run })).toEqual({ status: 'no-token' });
    expect(calls).toHaveLength(0);
  });

  it('skips a machine without gh', async () => {
    expect(await projectGithubLogin({ token: TOKEN, run: fakeGh({ ghMissing: true }).run })).toEqual({ status: 'gh-missing' });
  });

  it('leaves a login that already matches, without touching the network', async () => {
    const { run, calls } = fakeGh({ current: TOKEN });
    expect(await projectGithubLogin({ token: TOKEN, run })).toEqual({ status: 'current', record: inStep(TOKEN) });
    expect(calls.map((c) => c.args)).toEqual(['auth token --hostname github.com']);
  });

  it('signs a fresh machine in with the token on stdin and wires git', async () => {
    const { run, calls } = fakeGh();
    expect(await projectGithubLogin({ token: TOKEN, run })).toEqual({ status: 'logged-in', reason: 'no-login', record: inStep(TOKEN) });
    const login = calls.find((c) => c.args.includes('login'));
    expect(login.input).toBe(TOKEN);
    expect(login.args).not.toContain(TOKEN);
    expect(calls.some((c) => c.args.startsWith('auth setup-git'))).toBe(true);
  });

  it('reports a rejected login without leaking the token', async () => {
    const r = await projectGithubLogin({ token: TOKEN, run: fakeGh({ loginOk: false }).run });
    expect(r.status).toBe('failed');
    expect(r.error).not.toContain(TOKEN);
    expect(r.record).toBeUndefined();
  });

  it('does not take an unreadable login for an empty one', async () => {
    const gh = fakeGh({ tokenError: 'failed to read keychain: user interaction not allowed' });
    const r = await projectGithubLogin({ token: TOKEN, run: gh.run });
    expect(r.status).toBe('failed');
    expect(gh.signedIn()).toBe(false);
  });
});

describe('a rotation still lands on every machine', () => {
  it('signs in when only the store moved, without asking GitHub', async () => {
    const gh = fakeGh({ current: 'ghp_old' });
    const r = await projectGithubLogin({ token: TOKEN, record: inStep('ghp_old'), run: gh.run });
    expect(r).toEqual({ status: 'logged-in', reason: 'rotation', record: inStep(TOKEN) });
    expect(gh.state.current).toBe(TOKEN);
    expect(gh.calls.some((c) => c.args.startsWith('api'))).toBe(false);
  });

  it('lands over a local login that was already reported, and says what it replaced', async () => {
    const gh = fakeGh({ current: LOCAL });
    const record = { store: fp('ghp_old'), gh: fp(LOCAL), reason: 'different-scopes', login: 'gregiteen', added: ['workflow'], removed: [] };
    const r = await projectGithubLogin({ token: TOKEN, record, run: gh.run });
    expect(r.status).toBe('logged-in');
    expect(r.reason).toBe('rotation');
    expect(r.replaced).toEqual({ reason: 'different-scopes', login: 'gregiteen', added: ['workflow'], removed: [] });
    expect(gh.state.current).toBe(TOKEN);
  });
});

describe("an operator's gh login is not silently undone", () => {
  it('keeps a refreshed token with wider scopes and reports what it adds', async () => {
    const gh = fakeGh({ current: LOCAL, tokens: WIDER });
    const r = await projectGithubLogin({ token: TOKEN, record: inStep(TOKEN), run: gh.run });
    expect(r).toMatchObject({ status: 'diverged', first: true, reason: 'different-scopes', added: ['workflow'], removed: [] });
    expect(r.record).toMatchObject({ store: fp(TOKEN), gh: fp(LOCAL) });
    expect(gh.signedIn()).toBe(false);
    expect(gh.state.current).toBe(LOCAL);
  });

  it('stays quiet and off the network once the difference is known', async () => {
    const first = await projectGithubLogin({ token: TOKEN, record: inStep(TOKEN), run: fakeGh({ current: LOCAL, tokens: WIDER }).run });
    const gh = fakeGh({ current: LOCAL, tokens: WIDER });
    const second = await projectGithubLogin({ token: TOKEN, record: first.record, run: gh.run });
    expect(second).toMatchObject({ status: 'diverged', first: false, added: ['workflow'] });
    expect(second.record).toEqual(first.record);
    expect(gh.calls.map((c) => c.args)).toEqual(['auth token --hostname github.com']);
  });

  it('keeps an unknown login on first look, before any record exists', async () => {
    const gh = fakeGh({ current: LOCAL, tokens: WIDER });
    expect(await projectGithubLogin({ token: TOKEN, run: gh.run })).toMatchObject({ status: 'diverged', first: true });
    expect(gh.signedIn()).toBe(false);
  });

  it('keeps a login with narrower scopes: the operator removed them on purpose', async () => {
    const gh = fakeGh({ current: LOCAL, tokens: { [LOCAL]: { login: 'gregiteen', scopes: BASE_SCOPES }, [TOKEN]: { login: 'gregiteen', scopes: `${BASE_SCOPES}, workflow` } } });
    expect(await projectGithubLogin({ token: TOKEN, record: inStep(TOKEN), run: gh.run })).toMatchObject({ status: 'diverged', added: [], removed: ['workflow'] });
    expect(gh.signedIn()).toBe(false);
  });

  it('keeps a login for another account', async () => {
    const gh = fakeGh({ current: LOCAL, tokens: { [LOCAL]: { login: 'someone-else', scopes: BASE_SCOPES }, [TOKEN]: { login: 'gregiteen', scopes: BASE_SCOPES } } });
    expect(await projectGithubLogin({ token: TOKEN, record: inStep(TOKEN), run: gh.run })).toMatchObject({ status: 'diverged', reason: 'different-account', login: 'someone-else', store_login: 'gregiteen' });
    expect(gh.signedIn()).toBe(false);
  });

  it('keeps a working login when the stored token is the dead one', async () => {
    const gh = fakeGh({ current: LOCAL, tokens: { [LOCAL]: { login: 'gregiteen', scopes: BASE_SCOPES }, [TOKEN]: 'rejected' } });
    expect(await projectGithubLogin({ token: TOKEN, record: inStep(TOKEN), run: gh.run })).toMatchObject({ status: 'diverged', reason: 'store-token-rejected' });
    expect(gh.signedIn()).toBe(false);
  });

  it('touches nothing and remembers nothing while GitHub cannot be reached', async () => {
    const gh = fakeGh({ current: LOCAL, tokens: { [LOCAL]: 'offline', [TOKEN]: 'offline' } });
    const record = inStep(TOKEN);
    const r = await projectGithubLogin({ token: TOKEN, record, run: gh.run });
    expect(r).toMatchObject({ status: 'diverged', first: false, reason: 'unverified' });
    expect(r.record).toBe(record);
    expect(gh.signedIn()).toBe(false);
  });

  it('notices a further change made after a known difference', async () => {
    const known = { store: fp(TOKEN), gh: fp('gho_previous'), reason: 'different-scopes', added: ['workflow'], removed: [] };
    const gh = fakeGh({ current: LOCAL, tokens: { [LOCAL]: { login: 'gregiteen', scopes: `${BASE_SCOPES}, delete_repo` }, [TOKEN]: { login: 'gregiteen', scopes: BASE_SCOPES } } });
    expect(await projectGithubLogin({ token: TOKEN, record: known, run: gh.run })).toMatchObject({ status: 'diverged', first: true, added: ['delete_repo'] });
  });
});

describe('a new token with the same scopes, asked for on purpose', () => {
  const SAME = { [LOCAL]: { login: 'gregiteen', scopes: BASE_SCOPES }, [TOKEN]: { login: 'gregiteen', scopes: BASE_SCOPES } };

  it('keeps a plain refresh, so it can be saved as the rotated token', async () => {
    const gh = fakeGh({ current: LOCAL, tokens: SAME });
    const r = await projectGithubLogin({ token: TOKEN, record: inStep(TOKEN), run: gh.run });
    expect(r).toMatchObject({ status: 'diverged', first: true, reason: 'new-token', added: [], removed: [] });
    expect(gh.signedIn()).toBe(false);
    expect(gh.state.current).toBe(LOCAL);
  });

  it('keeps it on a first look too, before any record exists', async () => {
    const gh = fakeGh({ current: LOCAL, tokens: SAME });
    expect(await projectGithubLogin({ token: TOKEN, run: gh.run })).toMatchObject({ status: 'diverged', reason: 'new-token' });
    expect(gh.signedIn()).toBe(false);
  });
});

describe('overwriting only when nothing is lost', () => {
  it('replaces a token GitHub rejects', async () => {
    const gh = fakeGh({ current: LOCAL, tokens: { [LOCAL]: 'rejected', [TOKEN]: { login: 'gregiteen', scopes: BASE_SCOPES } } });
    expect(await projectGithubLogin({ token: TOKEN, record: inStep(TOKEN), run: gh.run })).toMatchObject({ status: 'logged-in', reason: 'gh-token-rejected' });
    expect(gh.state.current).toBe(TOKEN);
  });

  it('returns to the store once a temporary scope is removed again', async () => {
    const known = { store: fp(TOKEN), gh: fp('gho_withdeleterepo'), reason: 'different-scopes', added: ['delete_repo'], removed: [] };
    const gh = fakeGh({ current: LOCAL, tokens: { [LOCAL]: { login: 'gregiteen', scopes: 'repo, gist, read:org' }, [TOKEN]: { login: 'gregiteen', scopes: BASE_SCOPES } } });
    const r = await projectGithubLogin({ token: TOKEN, record: known, run: gh.run });
    expect(r).toMatchObject({ status: 'logged-in', reason: 'same-scopes', record: inStep(TOKEN) });
    expect(r.replaced).toBeUndefined();
    expect(gh.state.current).toBe(TOKEN);
  });
});

describe('probing a token with GitHub', () => {
  it('reads scopes and login from the response, and passes the token only in the environment', async () => {
    const gh = fakeGh({ tokens: { [TOKEN]: { login: 'gregiteen', scopes: 'repo, gist, read:org' } } });
    expect(await probeGithubToken(TOKEN, gh.run)).toEqual({ state: 'ok', login: 'gregiteen', scopes: ['gist', 'read:org', 'repo'] });
    expect(gh.calls[0].args).not.toContain(TOKEN);
    expect(gh.calls[0].env).toEqual({ GH_TOKEN: TOKEN });
  });

  it('separates a rejected token from an unreachable network', async () => {
    expect((await probeGithubToken(TOKEN, fakeGh({ tokens: { [TOKEN]: 'rejected' } }).run)).state).toBe('rejected');
    expect((await probeGithubToken(TOKEN, fakeGh({ tokens: { [TOKEN]: 'offline' } }).run)).state).toBe('unknown');
  });

  it('treats a rate limit as not knowing, never as a dead token', async () => {
    const run = async () => ({ ok: false, code: 1, stdout: 'HTTP/2.0 403 Forbidden\r\n\r\n{"message":"rate limited"}', stderr: '' });
    expect((await probeGithubToken(TOKEN, run)).state).toBe('unknown');
  });

  it('reports a token with no classic scopes as holding none', async () => {
    const run = async () => ({ ok: true, code: 0, stdout: 'HTTP/2.0 200 OK\r\nServer: github.com\r\n\r\n{"login":"gregiteen"}', stderr: '' });
    expect(await probeGithubToken(TOKEN, run)).toEqual({ state: 'ok', login: 'gregiteen', scopes: [] });
  });
});

describe('inspecting without changing anything', () => {
  it('reports the difference with fingerprints and never a token', async () => {
    const gh = fakeGh({ current: LOCAL, tokens: WIDER });
    const status = await inspectGithubLogin({ token: TOKEN, run: gh.run });
    expect(status).toMatchObject({ state: 'diverged', added: ['workflow'], removed: [] });
    expect(status.gh.fingerprint).toBe(fp(LOCAL).slice(0, 12));
    expect(JSON.stringify(status)).not.toContain(LOCAL);
    expect(JSON.stringify(status)).not.toContain(TOKEN);
    expect(gh.signedIn()).toBe(false);
  });
});

describe('inspecting a dead token', () => {
  it('does not report scopes a rejected token merely failed to show', async () => {
    const gh = fakeGh({ current: LOCAL, tokens: { [LOCAL]: { login: 'gregiteen', scopes: BASE_SCOPES }, [TOKEN]: 'rejected' } });
    expect(await inspectGithubLogin({ token: TOKEN, run: gh.run })).toMatchObject({ state: 'diverged', added: [], removed: [], store: { state: 'rejected' } });
  });
});

describe('revoking a token', () => {
  it('sends it unauthenticated and trusts only a later rejection', async () => {
    const fetchImpl = vi.fn(async () => ({ status: 202 }));
    const answers = ['ok', 'ok', 'rejected'];
    const run = async () => {
      const next = answers.shift();
      return next === 'rejected' ? { ok: false, code: 1, stdout: REJECTED, stderr: '' } : { ok: true, code: 0, stdout: apiResponse('gregiteen', BASE_SCOPES), stderr: '' };
    };
    const r = await revokeGithubToken(TOKEN, { run, fetchImpl, sleep: async () => {} });
    expect(r).toEqual({ revoked: true, request_status: 202 });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.github.com/credentials/revoke');
    expect(Object.keys(init.headers).map((h) => h.toLowerCase())).not.toContain('authorization');
    expect(JSON.parse(init.body)).toEqual({ credentials: [TOKEN] });
  });

  it('does not claim success when the token keeps working', async () => {
    const run = async () => ({ ok: true, code: 0, stdout: apiResponse('gregiteen', BASE_SCOPES), stderr: '' });
    const r = await revokeGithubToken(TOKEN, { run, fetchImpl: async () => ({ status: 202 }), sleep: async () => {}, attempts: 2 });
    expect(r).toEqual({ revoked: false, request_status: 202 });
  });
});

describe('the child process gh really runs in', () => {
  // A real process, with a stand-in gh on PATH: this is what a mock of `run` cannot prove.
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-fake-gh-'));
  const script = path.join(bin, 'gh');
  fs.writeFileSync(script, '#!/bin/sh\necho "GH_TOKEN=${GH_TOKEN-unset} GITHUB_TOKEN=${GITHUB_TOKEN-unset} PROMPT=${GH_PROMPT_DISABLED-unset}"\ncat\n', { mode: 0o755 });

  it('drops tokens inherited from the daemon, so gh reports its own login', async () => {
    const saved = { GH_TOKEN: process.env.GH_TOKEN, GITHUB_TOKEN: process.env.GITHUB_TOKEN };
    process.env.GH_TOKEN = 'ambient-one';
    process.env.GITHUB_TOKEN = 'ambient-two';
    try {
      const res = await defaultRun(script, [], 'from-stdin');
      expect(res.stdout).toContain('GH_TOKEN=unset GITHUB_TOKEN=unset PROMPT=1');
      expect(res.stdout).toContain('from-stdin');
    } finally {
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });

  it('sets a token for one child only when asked', async () => {
    const res = await defaultRun(script, [], '', { GH_TOKEN: 'for-this-child' });
    expect(res.stdout).toContain('GH_TOKEN=for-this-child');
    expect(process.env.GH_TOKEN).not.toBe('for-this-child');
  });

  it('names a missing gh so the caller can skip the machine', async () => {
    const res = await defaultRun(path.join(bin, 'no-such-gh'), []);
    expect(res.code).toBe('ENOENT');
  });
});
