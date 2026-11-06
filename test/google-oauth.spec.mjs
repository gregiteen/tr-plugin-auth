import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createGoogleOAuth } from '../src/google-oauth.mjs';
import { loadSecretsSync, saveSecretsSync } from '../src/secrets-gateway.mjs';
import { authState, authLedger } from '../src/metadata-state.mjs';

const cfg = { GOOGLE_CLIENT_ID: 'fixture-client', GOOGLE_CLIENT_SECRET: 'fixture-secret', GOOGLE_REDIRECT_URI: 'https://example.test/auth/google/callback', GOOGLE_ALLOWED_EMAILS: ['owner@example.test'] };
const ok = data => ({ ok: true, json: async () => data });
const token = { access_token: 'fixture-access', refresh_token: 'fixture-refresh', expires_in: 3600, token_type: 'Bearer', scope: 'openid email profile' };
const user = { sub: 'subject-1', email: 'owner@example.test', email_verified: true, name: 'Owner' };
function fixture(extra = {}) {
  let secrets = structuredClone(cfg), rows = {}, events = [], clock = 0;
  const fetchImpl = vi.fn().mockResolvedValueOnce(ok(token)).mockResolvedValueOnce(ok(user));
  const service = createGoogleOAuth({ brainDir: '/isolated', load: () => structuredClone(secrets), save: (_brain, value) => { secrets = structuredClone(value); },
    metadata: { read: () => structuredClone(rows), write: value => { rows = structuredClone(value); } }, record: row => events.push(row), now: () => clock, fetchImpl, ...extra });
  const connect = async () => { const attempt = service.begin(); return service.complete({ code: 'fixture-code', state: new URL(attempt.url).searchParams.get('state'), browser: attempt.browser }); };
  return { service, connect, fetchImpl, secrets: () => secrets, rows: () => rows, events, advance: ms => { clock += ms; } };
}
describe('Google OAuth lifecycle', () => {
  it('binds callbacks to their browser, includes PKCE, and consumes the code only once', async () => {
    const f = fixture(); const attempt = f.service.begin(); const url = new URL(attempt.url);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    const args = { code: 'fixture-code', state: url.searchParams.get('state'), browser: attempt.browser };
    await expect(f.service.complete({ ...args, browser: 'wrong-browser' })).rejects.toThrow(/browser state/);
    expect(f.fetchImpl).not.toHaveBeenCalled();
    expect((await f.service.complete(args)).sub).toBe(user.sub);
    await expect(f.service.complete(args)).rejects.toThrow(/browser state/);
    expect(f.fetchImpl.mock.calls[0][1].body.get('code_verifier')).toBeTruthy();
  });
  it('rejects expired state before contacting Google', async () => {
    const f = fixture(); const attempt = f.service.begin(); f.advance(600001);
    await expect(f.service.complete({ code: 'code', state: new URL(attempt.url).searchParams.get('state'), browser: attempt.browser })).rejects.toThrow(/expired/);
    expect(f.fetchImpl).not.toHaveBeenCalled();
  });
  it('disables sign-in with no allowlist and rechecks it after receiving the profile', async () => {
    const settings = { ...cfg, GOOGLE_ALLOWED_EMAILS: ' , ' };
    const f = fixture({ load: () => ({ ...settings }) });
    expect(() => f.service.begin()).toThrow(/allowlist/);
    expect(f.fetchImpl).not.toHaveBeenCalled();
    settings.GOOGLE_ALLOWED_EMAILS = user.email;
    const attempt = f.service.begin();
    f.fetchImpl.mockReset().mockImplementationOnce(() => ok(token)).mockImplementationOnce(() => {
      settings.GOOGLE_ALLOWED_EMAILS = 'someone-else@example.test';
      return ok(user);
    });
    await expect(f.service.complete({ code: 'code', state: new URL(attempt.url).searchParams.get('state'), browser: attempt.browser })).rejects.toThrow(/not authorized/);
    expect(f.rows()).toEqual({});
  });
  it('fails closed on unavailable, unverified or unauthorized identities', async () => {
    for (const profile of [{ ...user, email_verified: false }, { ...user, email: 'other@example.test' }, { email_verified: true, email: user.email }]) {
      const f = fixture(); f.fetchImpl.mockReset().mockResolvedValueOnce(ok(token)).mockResolvedValueOnce(ok(profile));
      await expect(f.connect()).rejects.toThrow(); expect(f.secrets().google_oauth_accounts).toBeUndefined();
    }
    const f = fixture(); f.fetchImpl.mockReset().mockResolvedValueOnce(ok(token)).mockResolvedValueOnce({ ok: false });
    await expect(f.connect()).rejects.toThrow(/identity/); expect(f.rows()).toEqual({});
  });
  it('preserves refresh tokens when omitted and coalesces concurrent refresh', async () => {
    const f = fixture(); await f.connect(); f.advance(3600000);
    f.fetchImpl.mockResolvedValueOnce(ok({ ...token, refresh_token: undefined, access_token: 'new-access' }));
    expect(await Promise.all([f.service.access(user.sub), f.service.access(user.sub)])).toEqual(['new-access', 'new-access']);
    expect(f.fetchImpl).toHaveBeenCalledTimes(3);
    expect(f.secrets().google_oauth_accounts[user.sub].refresh_token).toBe(token.refresh_token);
    expect(JSON.stringify([f.rows(), f.events])).not.toContain(token.refresh_token);
    expect(JSON.stringify([f.rows(), f.events])).not.toContain('new-access');
  });
  it('marks invalid_grant reconnect-required and does not erase credentials on transient failures', async () => {
    const f = fixture(); await f.connect(); f.advance(3600000);
    f.fetchImpl.mockRejectedValueOnce(new Error('network failure'));
    await expect(f.service.access(user.sub)).rejects.toThrow(/network/);
    expect(f.secrets().google_oauth_accounts[user.sub].refresh_token).toBe(token.refresh_token);
    f.fetchImpl.mockResolvedValueOnce({ ok: false, json: async () => ({ error: 'invalid_grant', error_description: 'secret provider text' }) });
    await expect(f.service.access(user.sub)).rejects.toThrow(/reconnect/);
    expect(f.secrets().google_oauth_accounts[user.sub]).toBeUndefined();
    expect(f.rows()[user.sub].status).toBe('reconnect_required');
    expect(JSON.stringify(f.events)).not.toContain('secret provider text');
  });
  it('requires confirmed revocation and refuses refresh after disconnect', async () => {
    const f = fixture(); await f.connect(); f.fetchImpl.mockResolvedValueOnce({ ok: false });
    await expect(f.service.disconnect(user.sub)).rejects.toThrow(/retained/);
    expect(f.secrets().google_oauth_accounts[user.sub]).toBeTruthy();
    f.fetchImpl.mockResolvedValueOnce({ ok: true }); await f.service.disconnect(user.sub);
    expect(f.rows()[user.sub].status).toBe('disconnected');
    await expect(f.service.access(user.sub)).rejects.toThrow(/not connected/);
  });
  it('does not resurrect a connection disconnected while refresh is in flight', async () => {
    const f = fixture(); await f.connect(); f.advance(3600000); let release;
    f.fetchImpl.mockImplementationOnce(() => new Promise(resolve => { release = resolve; })).mockResolvedValueOnce({ ok: true });
    const refresh = f.service.access(user.sub); await f.service.disconnect(user.sub);
    release(ok(token)); await expect(refresh).rejects.toThrow(/changed/);
    expect(f.secrets().google_oauth_accounts[user.sub]).toBeUndefined();
  });
  it('encrypts real stored tokens and emits native SSSS metadata without secret values', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'google-native-'));
    const prior = process.env.TR_SECRETS_PASSWORD; process.env.TR_SECRETS_PASSWORD = 'isolated fixture encryption password';
    try {
      saveSecretsSync(root, cfg);
      const service = createGoogleOAuth({ brainDir: root, fetchImpl: vi.fn().mockResolvedValueOnce(ok(token)).mockResolvedValueOnce(ok(user)) });
      const attempt = service.begin(); await service.complete({ code: 'code', state: new URL(attempt.url).searchParams.get('state'), browser: attempt.browser });
      expect(loadSecretsSync(root).google_oauth_accounts[user.sub].refresh_token).toBe(token.refresh_token);
      expect(fs.readFileSync(path.join(root, 'config/secrets.enc')).includes(Buffer.from(token.refresh_token))).toBe(false);
      const metadata = fs.readFileSync(authState(path.join(root, 'config/google-oauth-metadata.json')).documentPath, 'utf8');
      expect(metadata).toContain('connected'); expect(metadata).not.toContain(token.refresh_token); expect(metadata).not.toContain(token.access_token);
      expect(authLedger(path.join(root, 'logs/google-oauth.jsonl')).map(row => row.action)).toEqual(['google_oauth_intent', 'google_oauth_committed']);
    } finally { fs.rmSync(root, { recursive: true, force: true }); if (prior === undefined) delete process.env.TR_SECRETS_PASSWORD; else process.env.TR_SECRETS_PASSWORD = prior; }
  });
});
