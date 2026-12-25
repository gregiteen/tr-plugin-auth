import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { createServerAuth } from '../src/server-auth.mjs';
import { createPasswordlessAuth } from '../src/passwordless-auth.mjs';
import { createAuthRouter } from '../src/routes/auth.mjs';

const MESH_PEER_IP = [100, 64, 0, 2].join('.');
const PUBLIC_PEER_IP = [203, 0, 113, 42].join('.');

function parseSetCookies(headerVal) {
  const list = Array.isArray(headerVal) ? headerVal : headerVal ? [headerVal] : [];
  const jar = {};
  for (const raw of list) {
    const first = raw.split(';')[0] || '';
    const eq = first.indexOf('=');
    if (eq > 0) {
      const k = first.slice(0, eq).trim();
      const v = decodeURIComponent(first.slice(eq + 1).trim());
      if (v) jar[k] = v;
      else delete jar[k];
    }
  }
  return jar;
}

function parseIncomingCookieHeader(cookieHeader) {
  const out = {};
  if (typeof cookieHeader !== 'string' || !cookieHeader) return out;
  for (const pair of cookieHeader.split(';')) {
    const eq = pair.indexOf('=');
    if (eq > 0) {
      out[pair.slice(0, eq).trim()] = decodeURIComponent(pair.slice(eq + 1).trim());
    }
  }
  return out;
}

describe('AU-MESH-01 & AU-PWDLESS-01: Mesh auto-login, 6-digit codes, magic links & password reset', () => {
  let tmpRoot;
  let brainDir;
  let oldEnv;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-auth-mesh-pwdless-'));
    brainDir = path.join(tmpRoot, 'brain');
    fs.mkdirSync(path.join(brainDir, 'config'), { recursive: true });
    oldEnv = {
      TR_SECRETS_PASSWORD: process.env.TR_SECRETS_PASSWORD,
      TR_SECRETS_NO_KEYCHAIN: process.env.TR_SECRETS_NO_KEYCHAIN,
      TR_SECRETS_BRAIN: process.env.TR_SECRETS_BRAIN,
    };
    process.env.TR_SECRETS_PASSWORD = 'synthetic-mesh-pwdless-master-key';
    process.env.TR_SECRETS_NO_KEYCHAIN = '1';
    process.env.TR_SECRETS_BRAIN = brainDir;
  });

  afterEach(() => {
    for (const [k, v] of Object.entries(oldEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  function buildTestApp({ simulatedRemoteIp = MESH_PEER_IP, secrets = {}, fetchImpl } = {}) {
    const keys = new Map([
      ['scoped-reader-pat', { id: 'k1', name: 'reader', scopes: ['memory:read'], expires_at: null }],
    ]);
    const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const watchdog = {
      isIpBlocked: () => false,
      recordAuthFailure: vi.fn(),
      resetAuthFailures: vi.fn(),
    };
    const auth = createServerAuth({
      brainDir,
      authBrainDir: brainDir,
      nodeEnv: 'production',
      watchdog,
      findValidKeyByToken: (tok) => keys.get(tok) || null,
      keyHasAnyScope: (principal, reqScopes) =>
        reqScopes.some((s) => (principal.scopes || []).includes(s)),
      recordKeyUsage: () => true,
      logger,
    });

    const passwordless = createPasswordlessAuth({
      authBrainDir: brainDir,
      loadSecurityConfig: auth.loadSecurityConfig,
      loadSecrets: () => secrets,
      fetchImpl,
      logger,
    });

    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.cookies = parseIncomingCookieHeader(req.headers.cookie);
      const overrideIp = req.headers['x-test-socket-ip'] || simulatedRemoteIp;
      Object.defineProperty(req.socket, 'remoteAddress', {
        value: String(overrideIp),
        configurable: true,
      });
      next();
    });
    app.use(
      createAuthRouter({
        auth,
        logger,
        BRAIN_DIR: brainDir,
        googleOAuth: { config: () => { throw new Error('unconfigured'); } },
        passwordlessAuth: passwordless,
      }),
    );
    app.get('/api/admin-only', auth.requireAuth, auth.requireScope('config:write'), (req, res) => {
      res.json({ ok: true, auth: req.auth });
    });

    return { app, auth, passwordless };
  }

  it('auto-authenticates direct WireGuard mesh browsers, blocks proxied headers, preserves PAT scopes, and honors logout/mesh-login', async () => {
    const { app, auth } = buildTestApp({ simulatedRemoteIp: MESH_PEER_IP });
    await auth.setDashboardPassword('initial-strong-password');

    // 1. Direct mesh browser request gets auto-authenticated and receives session cookie
    const meRes = await request(app).get('/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body).toEqual({ authenticated: true, method: 'mesh' });
    const cookies1 = parseSetCookies(meRes.headers['set-cookie']);
    expect(typeof cookies1.session).toBe('string');

    // 2. Proxied request over mesh socket (X-Forwarded-For present) MUST NOT auto-authenticate
    const proxiedRes = await request(app)
      .get('/auth/me')
      .set('X-Forwarded-For', PUBLIC_PEER_IP);
    expect(proxiedRes.status).toBe(401);

    // 3. Scoped Bearer PAT over mesh socket retains restricted scopes and cannot access config:write
    const patRes = await request(app)
      .get('/api/admin-only')
      .set('Authorization', 'Bearer scoped-reader-pat');
    expect(patRes.status).toBe(403);

    // 4. Explicit logout sets tr_mesh_logged_out=1 pause cookie and pauses auto-login
    const logoutRes = await request(app).post('/auth/logout');
    expect(logoutRes.status).toBe(200);
    const logoutCookies = parseSetCookies(logoutRes.headers['set-cookie']);
    expect(logoutCookies.tr_mesh_logged_out).toBe('1');

    const pausedMe = await request(app)
      .get('/auth/me')
      .set('Cookie', 'tr_mesh_logged_out=1');
    expect(pausedMe.status).toBe(401);

    const pausedProviders = await request(app)
      .get('/auth/providers')
      .set('Cookie', 'tr_mesh_logged_out=1');
    expect(pausedProviders.body.mesh).toEqual({ eligible: true, paused: true });

    // 5. POST /auth/mesh-login resumes direct mesh session and clears pause cookie, while refusing non-mesh callers
    const deniedPublicMeshLogin = await request(app)
      .post('/auth/mesh-login')
      .set('x-test-socket-ip', PUBLIC_PEER_IP);
    expect(deniedPublicMeshLogin.status).toBe(403);

    const resumed = await request(app)
      .post('/auth/mesh-login')
      .set('Cookie', 'tr_mesh_logged_out=1');
    expect(resumed.status).toBe(200);
    expect(resumed.body).toEqual({ success: true, user: 'admin', method: 'mesh' });
    const resumedCookies = parseSetCookies(resumed.headers['set-cookie']);
    expect(typeof resumedCookies.session).toBe('string');
    expect(resumedCookies.tr_mesh_logged_out).toBeUndefined();
  });

  it('delivers SMTP2GO email & Telnyx SMS 6-digit codes and magic links, resets password, and blocks replay/open-redirect', async () => {
    const sentMessages = [];
    const fetchImpl = vi.fn(async (url, init) => {
      const body = init?.body ? JSON.parse(init.body) : null;
      sentMessages.push({ url: String(url), body });
      return {
        ok: true,
        status: 200,
        json: async () => ({ data: { succeeded: 1, failed: 0 } }),
      };
    });

    const { app, auth } = buildTestApp({
      simulatedRemoteIp: PUBLIC_PEER_IP,
      secrets: {
        OPERATOR_EMAIL: 'operator@example.test',
        SMTP2GO_API_KEY: 'api-smtp2go-fixture',
        SMTP2GO_SENDER_EMAIL: 'noreply@example.test',
        OPERATOR_PHONE: '+13035550199',
        TELNYX_API_KEY: 'KEY_TELNYX_FIXTURE',
        TELNYX_FROM_NUMBER: '+17205550100',
      },
      fetchImpl,
    });
    await auth.setDashboardPassword('old-dashboard-password');

    // Providers discovery masks email & phone and never leaks API keys
    const provRes = await request(app).get('/auth/providers');
    expect(provRes.status).toBe(200);
    expect(provRes.body.passwordless).toEqual({
      enabled: true,
      email: true,
      sms: true,
      masked_email: 'op******@example.test',
      masked_phone: '+13•••0199',
    });
    expect(JSON.stringify(provRes.body)).not.toContain('api-smtp2go-fixture');
    expect(JSON.stringify(provRes.body)).not.toContain('KEY_TELNYX_FIXTURE');

    // Reject unauthorized email destination
    const badDest = await request(app)
      .post('/auth/recovery/send')
      .send({ channel: 'email', destination: 'intruder@example.test' });
    expect(badDest.status).toBe(400);
    expect(sentMessages.length).toBe(0);

    // Send email 6-digit code + magic link
    const sendEmail = await request(app)
      .post('/auth/recovery/send')
      .send({ channel: 'email', nextPath: '/memory' });
    expect(sendEmail.status).toBe(200);
    expect(sendEmail.body.ok).toBe(true);
    expect(sendEmail.body.channel).toBe('email');
    expect(sentMessages.length).toBe(1);

    const emailText = sentMessages[0].body.text_body;
    const codeMatch = emailText.match(/code is: (\d{6})/);
    expect(codeMatch).not.toBeNull();
    const code = codeMatch[1];

    // Short newPassword returns 400 WITHOUT burning the single-use code
    const shortPwd = await request(app).post('/auth/recovery/verify').send({
      challengeId: sendEmail.body.challengeId,
      code,
      newPassword: 'short',
    });
    expect(shortPwd.status).toBe(400);

    // Valid 6-digit code + newPassword resets dashboard password and signs in
    const verifyRes = await request(app).post('/auth/recovery/verify').send({
      challengeId: sendEmail.body.challengeId,
      code,
      newPassword: 'reset-strong-password-2026',
    });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body).toEqual({
      success: true,
      user: 'admin',
      method: 'passwordless',
      channel: 'email',
      passwordUpdated: true,
      nextPath: '/memory',
    });
    const sessionCookies = parseSetCookies(verifyRes.headers['set-cookie']);
    expect(typeof sessionCookies.session).toBe('string');

    // Replaying the same 6-digit code fails with 401
    const replayCode = await request(app).post('/auth/recovery/verify').send({
      challengeId: sendEmail.body.challengeId,
      code,
    });
    expect(replayCode.status).toBe(401);

    // Updated password works on standard POST /auth/login
    const newLogin = await request(app)
      .post('/auth/login')
      .send({ password: 'reset-strong-password-2026' });
    expect(newLogin.status).toBe(200);

    // Send SMS challenge via Telnyx and consume the magic link
    const sendSms = await request(app)
      .post('/auth/recovery/send')
      .send({ channel: 'sms', nextPath: '/plugins' });
    expect(sendSms.status).toBe(200);
    expect(sentMessages.length).toBe(2);
    const smsText = sentMessages[1].body.text;
    const tokenMatch = smsText.match(/token=([A-Za-z0-9_-]+)/);
    expect(tokenMatch).not.toBeNull();
    const magicToken = tokenMatch[1];

    // Consuming magic link sets session cookie and sanitizes open-redirect next query
    const magicRes = await request(app).get(
      `/auth/magic?token=${encodeURIComponent(magicToken)}&next=${encodeURIComponent('//evil.example/phish')}`,
    );
    expect(magicRes.status).toBe(302);
    expect(magicRes.headers.location).toBe('/');
    expect(parseSetCookies(magicRes.headers['set-cookie']).session).toBeTruthy();

    // Replaying magic link fails with 401
    const replayMagic = await request(app).get(
      `/auth/magic?token=${encodeURIComponent(magicToken)}`,
    );
    expect(replayMagic.status).toBe(401);
  });
});
