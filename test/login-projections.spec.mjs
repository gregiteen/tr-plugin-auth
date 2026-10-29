import { describe, expect, it } from 'vitest';
import { projectGithubLogin } from '../src/login-projections.mjs';

const TOKEN = 'ghp_exampletoken1234567890';

function fakeRun({ current, loginOk = true, ghMissing = false } = {}) {
  const calls = [];
  const run = async (cmd, args, input) => {
    calls.push({ args: args.join(' '), input });
    if (ghMissing) return { ok: false, code: 'ENOENT', stdout: '', stderr: '' };
    if (args[0] === 'auth' && args[1] === 'token') return current ? { ok: true, code: 0, stdout: `${current}\n`, stderr: '' } : { ok: false, code: 1, stdout: '', stderr: 'no token' };
    if (args[1] === 'login') return loginOk ? { ok: true, code: 0, stdout: '', stderr: '' } : { ok: false, code: 1, stdout: '', stderr: `error validating token ${TOKEN}: missing scope` };
    return { ok: true, code: 0, stdout: '', stderr: '' };
  };
  return { run, calls };
}

describe('gh login from github_token', () => {
  it('does nothing without a token', async () => {
    const { run, calls } = fakeRun();
    expect(await projectGithubLogin({ token: '', run })).toEqual({ status: 'no-token' });
    expect(calls).toHaveLength(0);
  });

  it('skips a machine without gh', async () => {
    expect(await projectGithubLogin({ token: TOKEN, run: fakeRun({ ghMissing: true }).run })).toEqual({ status: 'gh-missing' });
  });

  it('leaves a login that already matches', async () => {
    const { run, calls } = fakeRun({ current: TOKEN });
    expect(await projectGithubLogin({ token: TOKEN, run })).toEqual({ status: 'current' });
    expect(calls.map((c) => c.args)).toEqual(['auth token']);
  });

  it('signs in with the token on stdin and wires git', async () => {
    const { run, calls } = fakeRun({ current: 'ghp_old' });
    expect(await projectGithubLogin({ token: TOKEN, run })).toEqual({ status: 'logged-in' });
    const login = calls.find((c) => c.args.includes('login'));
    expect(login.input).toBe(TOKEN);
    expect(login.args).not.toContain(TOKEN);
    expect(calls.some((c) => c.args.startsWith('auth setup-git'))).toBe(true);
  });

  it('reports a rejected login without leaking the token', async () => {
    const r = await projectGithubLogin({ token: TOKEN, run: fakeRun({ loginOk: false }).run });
    expect(r.status).toBe('failed');
    expect(r.error).not.toContain(TOKEN);
  });
});
