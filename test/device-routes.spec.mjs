import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseDocument } from '@gregiteen/ssss-cli/frontmatter';
import cookieParser from 'cookie-parser';
import express from 'express';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createKeyStore } from '../src/access-keys.mjs';
import { createDeviceStore } from '../src/devices.mjs';
import { authState } from '../src/metadata-state.mjs';
import { saveSecretsSync } from '../src/secrets-gateway.mjs';

const brainDir = process.env.TR_SECRETS_BRAIN;
const contentBrain = path.join(process.env.AGENT_DIR, 'content-brain');
const device = { name: 'Office phone', kind: 'phone', platform: 'iOS' };
let client;
let cookie;
let keys;
let signDashboardSession;

beforeAll(async () => {
  vi.stubEnv('TR_SECRETS_PASSWORD', randomBytes(32).toString('hex'));
  vi.stubEnv('TR_BRAIN', contentBrain);
  saveSecretsSync(brainDir, { SESSION_SECRET: randomBytes(32).toString('hex') });
  const { createMemoryApp } = await import('total-recall-brain/src/server/memory-app.mjs');
  const { requireAuth, signSessionToken } = await import('total-recall-brain/src/server/auth.mjs');
  signDashboardSession = signSessionToken;
  const app = express().use(cookieParser());
  app.get('/fixture/device-identity', requireAuth, (req, res) => res.json({ device_id: req.auth.device_id }));
  app.get('/fixture/profile-identity', requireAuth, (req, res) => res.json({ principal: req.auth.profile_principal }));
  app.use(createMemoryApp());
  client = request(app);
  cookie = 'session=' + signSessionToken({ user: 'fixture' }, { ttlSeconds: 3_600 });
  keys = createKeyStore({ brainDir });
});

afterEach(() => vi.restoreAllMocks());
afterAll(() => vi.unstubAllEnvs());

const start = () => client.post('/api/devices/pair/start').set('Cookie', cookie);
const claim = (code, label = device) => client.post('/api/devices/pair/claim').send({ code, device: label });
const bearer = key => 'Bearer ' + key;
const deviceFile = id => path.join(brainDir, 'memory-vault', 'system', 'devices', id + '.md');
const readDevice = id => parseDocument(fs.readFileSync(deviceFile(id), 'utf8')).data;

it('binds a new pairing to its verified account and ignores the claimant’s account fields', async () => {
  const session = claims => 'session=' + signDashboardSession(claims, { ttlSeconds: 3_600 });
  const local = session({ user: 'admin' });
  const google = session({ user: 'admin', auth_type: 'google_oauth2', google_sub: 'test-provider-subject' });
  const identity = '/fixture/profile-identity';
  await client.get(identity).set('Cookie', local).expect(200, { principal: 'local:dashboard' });
  const remote = await client.get(identity).set('Cookie', google).expect(200);
  expect(remote.body.principal).toMatch(/^google:[a-f0-9]{64}$/);
  const started = await client.post('/api/devices/pair/start').set('Cookie', local).expect(200);
  const enrolled = await client.post('/api/devices/pair/claim').send({
    code: started.body.code, device, profile_principal: remote.body.principal,
  }).expect(201);
  expect(enrolled.body.scopes).toContain('home-layout:write');
  expect(enrolled.body.scopes).not.toContain('config:write');
  await client.get(identity).set('Authorization', bearer(enrolled.body.key)).expect(200, { principal: 'local:dashboard' });
  const unrelatedKey = keys.issueKey('Unbound profile scope', { scopes: ['home-layout:write'] });
  await client.get(identity).set('Authorization', bearer(unrelatedKey.token)).expect(200, {});
  const revoked = readDevice(enrolled.body.device_id);
  expect(revoked.profile_principal).toBe('local:dashboard');
}, 45_000);

async function pair(label = device) {
  const started = await start();
  expect(started.status).toBe(200);
  const claimed = await claim(started.body.code, label);
  expect(claimed.status).toBe(201);
  return { code: started.body.code, ...claimed.body };
}

it('requires a real dashboard session with key permission to start pairing', async () => {
  const keyAdmin = keys.issueKey('Key operator', { scopes: ['keys:write'] });
  expect((await client.post('/api/devices/pair/start')).status).toBe(401);
  expect((await client.post('/api/devices/pair/start').set('Authorization', bearer(keyAdmin.token))).status).toBe(403);
  const now = Date.now();
  vi.spyOn(Date, 'now').mockReturnValue(now);
  const started = await start();
  expect(started.status).toBe(200);
  expect(started.headers['cache-control']).toBe('no-store');
  expect(Date.parse(started.body.expires_at)).toBe(now + 120_000);
  const pending = authState(path.join(brainDir, 'config', 'device-pairing')).documentPath;
  expect(fs.readFileSync(pending, 'utf8').includes(started.body.code)).toBe(false);
});

it('refuses an expired code at the 120-second boundary without issuing a key', async () => {
  const count = keys.loadKeys().length;
  const started = await start();
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse(started.body.expires_at));
  const response = await claim(started.body.code);
  expect(response.status).toBe(401);
  expect(response.body).not.toHaveProperty('key');
  expect(keys.loadKeys()).toHaveLength(count);
});

it('claims once even when two requests race, stores the device, and uses the default Bearer scopes', async () => {
  const count = keys.loadKeys().length;
  const started = await start();
  const code = started.body.code;
  const results = await Promise.all([claim(code), claim(code)]);
  expect(results.map(result => result.status).sort()).toEqual([201, 401]);
  const accepted = results.find(result => result.status === 201);
  expect(accepted.headers['cache-control']).toBe('no-store');
  const { device_id, key, scopes } = accepted.body;
  expect(scopes).toEqual([
    'chat:*', 'files:read', 'files:write', 'jobs:*', 'plugins:run',
    'models:read', 'config:read', 'health:read',
  ]);
  expect(key?.startsWith('tr_')).toBe(true);
  const storedKey = keys.findValidKeyByToken(key);
  expect(storedKey.device_id).toBe(device_id);
  expect(keys.loadKeys()).toHaveLength(count + 1);
  expect(device_id).toMatch(/^device-[a-f0-9-]+$/);
  expect(readDevice(device_id)).toMatchObject({
    type: 'device:record', title: device.name, description: 'Paired device',
    timestamp: expect.any(String), id: device_id, ...device, key_id: storedKey.id,
    paired_at: expect.any(String), last_seen: expect.any(String), status: 'active',
  });
  const contents = fs.readFileSync(deviceFile(device_id), 'utf8');
  expect(contents.includes(key) || contents.includes(code)).toBe(false);
  expect(fs.existsSync(contentBrain)).toBe(false);
  expect((await client.get('/auth/me').set('Authorization', bearer(key))).status).toBe(200);
  expect((await client.get('/api/devices').set('Authorization', bearer(key))).status).toBe(403);
  const replay = await claim(code);
  expect(replay.status).toBe(401);
  expect(replay.body).not.toHaveProperty('key');
});

it('validates device fields before consuming the code', async () => {
  const started = await start();
  const code = started.body.code;
  expect((await claim(code, { ...device, kind: 'console' })).status).toBe(400);
  const key = keys.issueKey('Fixture', { scopes: [] });
  expect((await claim(code, { ...device, platform: key.token })).status).toBe(400);
  expect((await claim(code, { ...device, kind: 'watch' })).status).toBe(201);
});

it('lists metadata, updates last seen and revokes the device and its Bearer key', async () => {
  const enrolled = await pair({ ...device, name: 'Lost phone' });
  const id = enrolled.device_id;
  const endpoint = '/api/devices/' + id;
  const reader = keys.issueKey('Device reader', { scopes: ['devices:read'] });
  const writer = keys.issueKey('Device revoker', { scopes: ['devices:write'] });
  const key = keys.findValidKeyByToken(enrolled.key);
  const later = Date.parse(readDevice(id).paired_at) + 60_001;
  vi.spyOn(Date, 'now').mockReturnValue(later);
  const identity = token => client.get('/fixture/device-identity?device_id=forged')
    .set('X-Device-Id', 'forged').set('Authorization', bearer(token));
  const verified = await identity(enrolled.key);
  expect(verified.status).toBe(200);
  expect(verified.body).toEqual({ device_id: id });
  const ordinary = await identity(reader.token);
  expect(ordinary.status).toBe(200);
  expect(ordinary.body).not.toHaveProperty('device_id');
  const unlinked = keys.issueDeviceKey('Unlinked fixture key', id);
  const mismatched = await identity(unlinked.token);
  expect(mismatched.status).toBe(401);
  expect(mismatched.body).not.toHaveProperty('device_id');
  expect(Date.parse(readDevice(id).last_seen)).toBe(later);
  expect((await client.get('/api/devices')).status).toBe(401);
  const listed = await client.get('/api/devices').set('Authorization', bearer(reader.token));
  expect(listed.status).toBe(200);
  expect(listed.body.devices.find(device => device.id === id)).toMatchObject({
    name: 'Lost phone', key_id: key.id, status: 'active', config_write: false,
  });
  expect(JSON.stringify(listed.body).includes(enrolled.key)).toBe(false);
  expect((await client.delete(endpoint).set('Authorization', bearer(reader.token))).status).toBe(403);
  expect((await client.delete('/api/devices/%74' + enrolled.key.slice(1))
    .set('Authorization', bearer(writer.token))).status).toBe(404);
  expect(keys.listKeyUsage(writer.id).some(event => event.path === '/api/devices/[redacted]')).toBe(true);
  expect((await client.delete(endpoint).set('Authorization', bearer(writer.token))).body).toEqual({ id, revoked: true });
  expect((await client.delete(endpoint).set('Cookie', cookie)).status).toBe(200);
  expect(readDevice(id)).toMatchObject({ status: 'revoked', revoked_at: expect.any(String) });
  expect(keys.findValidKeyByToken(enrolled.key)).toBeNull();
  const refused = await identity(enrolled.key);
  expect(refused.status).toBe(401);
  expect(refused.body).not.toHaveProperty('device_id');
  expect(JSON.stringify(keys.listKeyUsage(key.id)).includes(enrolled.key)).toBe(false);

  const disabled = await pair({ ...device, name: 'Disabled phone' });
  const disabledKey = keys.findValidKeyByToken(disabled.key);
  await createDeviceStore(brainDir).markRevoked(disabled.device_id, disabledKey.id);
  expect(keys.isValidToken(disabled.key)).toBe(true);
  const inactive = await identity(disabled.key);
  expect(inactive.status).toBe(401);
  expect(inactive.body).not.toHaveProperty('device_id');
});

it('lets only a dashboard session grant and remove config write for a single device', async () => {
  const enrolled = await pair();
  const endpoint = '/api/devices/' + enrolled.device_id;
  const operator = keys.issueKey('Device operator', { scopes: ['devices:write'] });
  const toggle = (enabled, header, credential) =>
    client.patch(endpoint).set(header, credential).send({ config_write: enabled });
  expect((await toggle(true, 'Authorization', bearer(operator.token))).status).toBe(403);
  expect((await toggle(true, 'Cookie', cookie)).body).toMatchObject({ config_write: true });
  expect(keys.keyHasScope(keys.findValidKeyByToken(enrolled.key), 'config:write')).toBe(true);
  expect((await toggle(false, 'Cookie', cookie)).body).toMatchObject({ config_write: false });
  expect(keys.keyHasScope(keys.findValidKeyByToken(enrolled.key), 'config:write')).toBe(false);
  expect(keys.KNOWN_SCOPES).toEqual(expect.arrayContaining([
    'files:write', 'jobs:read', 'jobs:write', 'plugins:run', 'devices:read', 'devices:write',
  ]));
});

it('rate limits anonymous claim attempts by client IP', async () => {
  for (let attempt = 0; attempt < 11; attempt++) {
    const response = await client.post('/api/devices/pair/claim')
      .set('X-Forwarded-For', '192.0.2.4')
      .send({ code: 'invalid', device });
    expect(response.status).toBe(attempt < 10 ? 401 : 429);
    if (attempt === 10) expect(response.headers['retry-after']).toBeTruthy();
  }
});

it('refuses enrollment on device storage failure and leaves no usable key', async () => {
  const directory = path.dirname(deviceFile('fixture'));
  const saved = directory + '.saved';
  const before = new Set(keys.loadKeys().map(key => key.id));
  const started = await start();
  const code = started.body.code;
  fs.mkdirSync(directory, { recursive: true });
  fs.renameSync(directory, saved);
  try {
    fs.writeFileSync(directory, 'fixture blocking the device directory');
    const response = await claim(code).set('X-Forwarded-For', '192.0.2.5');
    expect(response.status).toBe(503);
    expect(response.body).not.toHaveProperty('key');
    const added = keys.loadKeys().filter(key => !before.has(key.id));
    expect(added).toHaveLength(1);
    expect(added[0].revoked).toBe(true);
  } finally {
    fs.rmSync(directory, { force: true });
    fs.renameSync(saved, directory);
  }
  expect((await claim(code).set('X-Forwarded-For', '192.0.2.5')).status).toBe(401);
});
