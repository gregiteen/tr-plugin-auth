import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  CODEX_CLIENT_ID,
  CODEX_REFRESH_URL,
  compareCodexLogins,
  codexStorageMode,
  leaderRefreshDue,
  parseCodexAuth,
  projectCodexHome,
  refreshCodexAuth,
} from '../src/codex-login.mjs';

const DAY = 24 * 60 * 60 * 1000;
const jwt = (claims) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;

/** A ChatGPT-mode auth.json shaped like Codex writes it (codex-rs/login/src/auth/storage.rs). */
export function codexAuth({ account = 'acct-1', refresh = 'rt-1', access, lastRefresh = '2026-11-26T07:52:32.158517Z', exp, provenance = true } = {}) {
  const refreshed = Date.parse(lastRefresh);
  return JSON.stringify({
    auth_mode: 'chatgpt',
    OPENAI_API_KEY: null,
    tokens: {
      id_token: jwt({ sub: 'u' }),
      access_token: access || jwt({ iat: Math.floor(refreshed / 1000), exp: exp ?? Math.floor((refreshed + 10 * DAY) / 1000) }),
      refresh_token: refresh,
      ...(provenance ? { oauth_provenance: { issuer: 'https://auth.openai.com', client_id: 'app_from_file' } } : {}),
      login_owner_id: 'owner-1',
      account_id: account,
    },
    last_refresh: lastRefresh,
  }, null, 2);
}

const home = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tr-codex-home-'));
const writeHome = (dir, text) => fs.writeFileSync(path.join(dir, 'auth.json'), text, { mode: 0o600 });
const readHome = (dir) => fs.readFileSync(path.join(dir, 'auth.json'), 'utf8');
const mode = (dir) => fs.statSync(path.join(dir, 'auth.json')).mode & 0o777;

describe('parseCodexAuth', () => {
  it('reads the account, dates and expiry and fingerprints the refresh token', () => {
    const parsed = parseCodexAuth(codexAuth());
    expect(parsed).toMatchObject({ ok: true, mode: 'chatgpt', account: 'acct-1', last_refresh: Date.parse('2026-11-26T07:52:32.158Z') });
    expect(parsed.expires_at - parsed.last_refresh).toBeGreaterThan(9.9 * DAY);
    expect(parsed.fingerprint).toMatch(/^[0-9a-f]{12}$/);
    expect(parsed.fingerprint).not.toBe(parseCodexAuth(codexAuth({ refresh: 'rt-2' })).fingerprint);
  });

  it('tells an API-key login and junk apart from a ChatGPT login', () => {
    expect(parseCodexAuth(JSON.stringify({ OPENAI_API_KEY: 'sk-x' })).mode).toBe('api-key');
    expect(parseCodexAuth('not json')).toEqual({ ok: false, error: 'not JSON' });
  });
});

describe('compareCodexLogins', () => {
  const a = parseCodexAuth(codexAuth({ refresh: 'rt-old', lastRefresh: '2026-11-20T00:00:00Z' }));
  const b = parseCodexAuth(codexAuth({ refresh: 'rt-new', lastRefresh: '2026-11-28T00:00:00Z' }));
  it('orders by last_refresh for the same account', () => {
    expect(compareCodexLogins(a, b)).toBe('b-newer');
    expect(compareCodexLogins(b, a)).toBe('a-newer');
    expect(compareCodexLogins(a, a)).toBe('same');
  });
  it('never orders different accounts or equal times with different tokens', () => {
    expect(compareCodexLogins(a, parseCodexAuth(codexAuth({ account: 'acct-2' })))).toBe('different-account');
    expect(compareCodexLogins(a, parseCodexAuth(codexAuth({ refresh: 'rt-other', lastRefresh: '2026-11-20T00:00:00Z' })))).toBe('unordered');
  });
});

describe('projectCodexHome', () => {
  const OLD = codexAuth({ refresh: 'rt-old', lastRefresh: '2026-11-20T00:00:00Z' });
  const NEW = codexAuth({ refresh: 'rt-new', lastRefresh: '2026-11-28T00:00:00Z' });

  it('writes the store copy into an empty home, owner-only', () => {
    const dir = home();
    const result = projectCodexHome({ home: dir, value: NEW });
    expect(result).toMatchObject({ status: 'written', reason: 'no-login' });
    expect(readHome(dir)).toBe(NEW);
    expect(mode(dir)).toBe(0o600);
    expect(fs.readdirSync(dir)).toEqual(['auth.json']);
  });

  it('creates a missing home directory at 0700', () => {
    const dir = path.join(home(), '.codex');
    expect(projectCodexHome({ home: dir, value: NEW }).status).toBe('written');
    expect(fs.statSync(dir).mode & 0o777).toBe(0o700);
  });

  it('replaces an older refresh of the same account', () => {
    const dir = home();
    writeHome(dir, OLD);
    expect(projectCodexHome({ home: dir, value: NEW })).toMatchObject({ status: 'written', reason: 'store-newer' });
    expect(readHome(dir)).toBe(NEW);
  });

  it('reports a newer local refresh for the caller to send back, and leaves the file alone', () => {
    const dir = home();
    writeHome(dir, NEW);
    const result = projectCodexHome({ home: dir, value: OLD });
    expect(result.status).toBe('node-newer');
    expect(result.text).toBe(NEW);
    expect(readHome(dir)).toBe(NEW);
  });

  it('is quiet when the home already holds the store copy', () => {
    const dir = home();
    writeHome(dir, NEW);
    expect(projectCodexHome({ home: dir, value: NEW }).status).toBe('current');
  });

  it.each([
    ['different-account', codexAuth({ account: 'acct-2', lastRefresh: '2026-11-01T00:00:00Z' })],
    ['local-api-key', JSON.stringify({ OPENAI_API_KEY: 'sk-local' })],
    ['local-unreadable', '{broken'],
  ])('never overwrites a login it cannot order (%s)', (reason, local) => {
    const dir = home();
    writeHome(dir, local);
    expect(projectCodexHome({ home: dir, value: NEW })).toMatchObject({ status: 'diverged', reason });
    expect(readHome(dir)).toBe(local);
  });

  it('refuses a home whose Codex keeps credentials in the keyring', () => {
    const dir = home();
    fs.writeFileSync(path.join(dir, 'config.toml'), 'model = "x"\ncli_auth_credentials_store = "keyring"\n[profiles.a]\n');
    expect(codexStorageMode(dir)).toBe('keyring');
    expect(projectCodexHome({ home: dir, value: NEW })).toMatchObject({ status: 'keyring', reason: 'keyring' });
    expect(fs.existsSync(path.join(dir, 'auth.json'))).toBe(false);
  });

  it('reads only top-level config keys', () => {
    const dir = home();
    fs.writeFileSync(path.join(dir, 'config.toml'), '[profiles.a]\ncli_auth_credentials_store = "keyring"\n');
    expect(codexStorageMode(dir)).toBe('file');
  });

  it('does nothing without a usable stored login', () => {
    const dir = home();
    expect(projectCodexHome({ home: dir, value: '' }).status).toBe('no-login-stored');
    expect(projectCodexHome({ home: dir, value: JSON.stringify({ OPENAI_API_KEY: 'sk' }) }).status).toBe('store-unusable');
    expect(fs.existsSync(path.join(dir, 'auth.json'))).toBe(false);
  });

  it('never puts a token in its result, apart from the write-back text', () => {
    const dir = home();
    writeHome(dir, NEW);
    const { text, ...rest } = projectCodexHome({ home: dir, value: OLD });
    expect(JSON.stringify(rest)).not.toMatch(/rt-new|rt-old/);
  });
});

describe('leaderRefreshDue', () => {
  const now = Date.parse('2026-12-04T00:00:00Z');
  it('is due when the access token has three days or less left', () => {
    expect(leaderRefreshDue(parseCodexAuth(codexAuth({ lastRefresh: '2026-11-26T00:00:00Z' })), now)).toBe(true); // expires 12-06
    expect(leaderRefreshDue(parseCodexAuth(codexAuth({ lastRefresh: '2026-11-29T00:00:00Z' })), now)).toBe(false); // expires 12-09
  });
  it('falls back to a 5-day last_refresh age when exp is unreadable', () => {
    expect(leaderRefreshDue(parseCodexAuth(codexAuth({ access: 'opaque', lastRefresh: '2026-11-28T00:00:00Z' })), now)).toBe(true);
    expect(leaderRefreshDue(parseCodexAuth(codexAuth({ access: 'opaque', lastRefresh: '2026-12-01T00:00:00Z' })), now)).toBe(false);
  });
});

describe('refreshCodexAuth', () => {
  const STORED = codexAuth({ refresh: 'rt-stored', lastRefresh: '2026-11-26T00:00:00Z' });
  const now = () => new Date('2026-12-04T12:00:00Z');

  it('sends Codex\'s refresh grant and keeps every other field', async () => {
    const calls = [];
    const fetchImpl = async (url, init) => { calls.push({ url, body: JSON.parse(init.body), headers: init.headers }); return { ok: true, status: 200, json: async () => ({ access_token: 'at-new', refresh_token: 'rt-next' }) }; };
    const result = await refreshCodexAuth(STORED, { fetchImpl, now, env: {} });
    expect(result.ok).toBe(true);
    expect(calls[0]).toMatchObject({ url: 'https://auth.openai.com/oauth/token', body: { grant_type: 'refresh_token', client_id: 'app_from_file', refresh_token: 'rt-stored', refresh_reason: 'scheduled' } });
    expect(calls[0].headers['content-type']).toBe('application/json');
    const next = JSON.parse(result.text);
    const before = JSON.parse(STORED);
    expect(next.tokens).toEqual({ ...before.tokens, access_token: 'at-new', refresh_token: 'rt-next' });
    expect(next.last_refresh).toBe('2026-12-04T12:00:00.000Z');
    expect(next.auth_mode).toBe('chatgpt');
    expect(JSON.stringify({ before: result.before, after: result.after })).not.toMatch(/rt-|at-new/);
  });

  it('uses Codex\'s fallbacks without provenance, and its override variable', async () => {
    const calls = [];
    const fetchImpl = async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); return { ok: true, status: 200, json: async () => ({ access_token: 'a' }) }; };
    await refreshCodexAuth(codexAuth({ provenance: false }), { fetchImpl, now, env: {} });
    await refreshCodexAuth(codexAuth(), { fetchImpl, now, env: { CODEX_REFRESH_TOKEN_URL_OVERRIDE: 'http://127.0.0.1:9/token' } });
    expect(calls[0]).toMatchObject({ url: CODEX_REFRESH_URL, body: { client_id: CODEX_CLIENT_ID } });
    expect(calls[1].url).toBe('http://127.0.0.1:9/token');
  });

  it.each([
    [401, { error: 'whatever' }, true],
    [400, { error: { code: 'refresh_token_reused' } }, true],
    [400, { error: 'invalid_grant' }, true],
    [400, { error: { code: 'rt-stored' } }, false],
    [503, {}, false],
  ])('classifies a %i answer as permanent=%s, without echoing tokens', async (status, body, permanent) => {
    const fetchImpl = async () => ({ ok: false, status, json: async () => ({ ...body, echoed: 'rt-stored' }) });
    const result = await refreshCodexAuth(STORED, { fetchImpl, now, env: {} });
    expect(result).toMatchObject({ ok: false, permanent, status });
    expect(JSON.stringify(result)).not.toContain('rt-stored');
  });

  it('treats an unreachable endpoint as temporary', async () => {
    const fetchImpl = async () => { throw new Error('endpoint connection failed', { cause: { code: 'rt-stored' } }); };
    const result = await refreshCodexAuth(STORED, { fetchImpl, now, env: {} });
    expect(result).toMatchObject({ ok: false, permanent: false });
    expect(JSON.stringify(result)).not.toContain('rt-stored');
  });
});
