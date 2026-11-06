import { it, expect, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createAuthRouter } from '../src/routes/auth.mjs';

function appFor(google, authType) {
  const pass = (_req, _res, next) => next();
  const auth = { requireAuth: (_req, res, _next) => res.status(401).json({ error: 'Authentication required' }), requireScope: () => pass, authRateLimiter: () => pass,
    isLocalRequest: () => false, loadSecurityConfig: () => ({ dashboard: {} }), loginHandler: pass, logoutHandler: pass, changePasswordHandler: pass,
    signSessionToken: vi.fn(() => 'fixture-session'), dashboardAuthState: () => ({ configured: true }), sessionCookieOptions: () => ({ httpOnly: true, sameSite: 'lax', secure: true }) };
  const changes = vi.fn((_req, res) => res.json({ success: true }));
  if (authType) auth.requireAuth = (req, _res, next) => { req.auth = { type: authType, scopes: ['config:write'] }; next(); };
  auth.changePasswordHandler = changes;
  const app = express(); app.use(express.json());
  app.use((req, _res, next) => { req.cookies = { tr_google_oauth: req.headers['x-fixture-cookie'] }; next(); });
  app.use(createAuthRouter({ auth, logger: { warn: vi.fn() }, BRAIN_DIR: '/isolated', googleOAuth: google }));
  return { app, auth, changes };
}
it('sets browser state without disclosing its cookie secret in JSON, and does not derive redirects from headers', async () => {
  const google = { begin: () => ({ browser: 'browser-secret', url: 'https://accounts.google.com/consent', redirectUri: 'https://example.test/auth/google/callback' }) };
  const { app } = appFor(google);
  const response = await request(app).get('/auth/google?format=json').set('Host', 'attacker.test').set('x-forwarded-host', 'attacker.test');
  expect(response.body.redirectUri).toBe('https://example.test/auth/google/callback');
  expect(JSON.stringify(response.body)).not.toContain('browser-secret');
  expect(response.headers['set-cookie'][0]).toContain('HttpOnly');
  expect(response.headers['cache-control']).toBe('no-store');
});

it('exposes only configured provider availability and denies password changes from a scoped token', async () => {
  const disabled = appFor({ config: () => { throw new Error('incomplete settings'); } }, 'pat');
  expect((await request(disabled.app).get('/auth/providers')).body.google).toEqual({ configured: false, client_id: null });
  expect((await request(disabled.app).post('/auth/change-password')).status).toBe(403);
  expect(disabled.changes).not.toHaveBeenCalled();
  const dashboard = appFor({ config: () => ({ clientId: 'fixture-client-id', clientSecret: 'private-value' }) }, 'dashboard_session');
  const providers = await request(dashboard.app).get('/auth/providers');
  expect(providers.body.google.configured).toBe(true);
  expect(JSON.stringify(providers.body)).not.toContain('private-value');
  expect((await request(dashboard.app).post('/auth/change-password')).status).toBe(200);
  expect(dashboard.changes).toHaveBeenCalledTimes(1);
});
it('never issues a session when Google verification fails and never returns provider errors', async () => {
  const { app, auth } = appFor({ complete: vi.fn().mockRejectedValue(new Error('fixture-access-secret')) });
  const response = await request(app).get('/auth/google/callback?code=code&state=state');
  expect(response.status).toBe(401); expect(auth.signSessionToken).not.toHaveBeenCalled();
  expect(JSON.stringify(response.body)).not.toContain('fixture-access-secret');
});
it('mints a bounded application session from verified identity and refuses unauthenticated credential operations', async () => {
  const google = { complete: vi.fn().mockResolvedValue({ sub: 'subject', email: 'owner@example.test', name: 'Owner' }), access: vi.fn(), disconnect: vi.fn() };
  const { app, auth } = appFor(google);
  const response = await request(app).get('/auth/google/callback?code=code&state=state&format=json').set('x-fixture-cookie', 'browser');
  expect(response.status).toBe(200);
  expect(google.complete).toHaveBeenCalledWith({ code: 'code', state: 'state', browser: 'browser' });
  expect(auth.signSessionToken).toHaveBeenCalledWith(expect.objectContaining({ google_sub: 'subject' }), { ttlSeconds: 86400 });
  expect((await request(app).post('/auth/google/accounts/subject/refresh')).status).toBe(401);
  expect((await request(app).post('/auth/google/accounts/subject/disconnect')).status).toBe(401);
  expect(google.access).not.toHaveBeenCalled(); expect(google.disconnect).not.toHaveBeenCalled();
});
