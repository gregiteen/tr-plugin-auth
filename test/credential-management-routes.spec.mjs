import { expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { randomBytes } from 'node:crypto';
import { createKeyStore } from '../src/access-keys.mjs';
import { createSecretsRouter } from '../src/routes/secrets.mjs';
import { getSecret, setSecret } from '../src/secrets-store.mjs';

it('edits, replaces, and removes a credential through the scoped encrypted store routes', async () => {
  vi.stubEnv('TR_SECRETS_PASSWORD', randomBytes(32).toString('hex'));
  const brain = process.env.TR_SECRETS_BRAIN;
  const key = 'TEST_CREDENTIAL_MANAGEMENT';
  const initial = randomBytes(24).toString('hex');
  const replacement = randomBytes(24).toString('hex');
  try {
    await setSecret(brain, key, initial, { repos: ['fixture-project'] });
    const store = createKeyStore({ brainDir: brain });
    const writer = store.issueKey('writer', { scopes: ['keys:write', 'config:write'] });
    const reader = store.issueKey('reader', { scopes: ['keys:read', 'config:read'] });
    const app = express().use(express.json()).use(createSecretsRouter({
      BRAIN_DIR: brain,
      requireAuth(req, res, next) {
        req.auth = store.findValidKeyByToken(req.headers.authorization?.slice(7));
        if (!req.auth) return res.sendStatus(401);
        next();
      },
      requireScope: (...scopes) => (req, res, next) =>
        scopes.some(scope => store.keyHasScope(req.auth, scope)) ? next() : res.sendStatus(403),
      badRequest: (res, error) => res.status(400).json({ error }),
      notFound: (res, error) => res.status(404).json({ error }),
      serverError: res => res.sendStatus(500),
    }));
    const endpoint = '/api/plugins/auth/secrets/' + key;
    const writerHeader = 'Bearer ' + writer.token;
    const readerHeader = 'Bearer ' + reader.token;
    const createKey = 'TEST_CREDENTIAL_CREATE';
    const createBody = { key: createKey, value: initial, repos: ['fixture-project'], create_only: true };
    const createEndpoint = '/api/plugins/auth/secrets';
    expect((await request(app).post(createEndpoint).set('Authorization', readerHeader).send(createBody)).status).toBe(403);
    const competing = await Promise.all([initial, replacement].map(value =>
      request(app).post(createEndpoint).set('Authorization', writerHeader).send({ ...createBody, value })));
    expect(competing.map(response => response.status).sort()).toEqual([201, 409]);
    const created = competing.find(response => response.status === 201);
    expect(created.body).toMatchObject({ key: createKey, repos: ['fixture-project'] });
    expect(JSON.stringify(created.body).includes(initial)).toBe(false);
    expect(JSON.stringify(created.body).includes(replacement)).toBe(false);
    const winningValue = competing[0].status === 201 ? initial : replacement;
    expect((await getSecret(brain, createKey)).value === winningValue).toBe(true);
    expect((await request(app).delete(createEndpoint + '/' + createKey).set('Authorization', writerHeader)).status).toBe(200);
    expect((await request(app).delete(endpoint).set('Authorization', readerHeader)).status).toBe(403);
    const edited = await request(app).patch(endpoint).set('Authorization', writerHeader)
      .send({ label: 'Credential under review', repos: ['other-fixture-project'] });
    expect(edited.status).toBe(200);
    expect(edited.body).toMatchObject({ key, label: 'Credential under review', repos: ['other-fixture-project'] });
    expect((await getSecret(brain, key)).value === initial).toBe(true);
    const rotated = await request(app).post(endpoint + '/rotate').set('Authorization', writerHeader)
      .send({ value: replacement });
    expect(rotated.status).toBe(200);
    expect(rotated.body).toMatchObject({ key, rotated: true });
    expect(JSON.stringify(rotated.body).includes(replacement)).toBe(false);
    expect((await getSecret(brain, key)).value === replacement).toBe(true);
    const removed = await request(app).delete(endpoint).set('Authorization', writerHeader);
    expect(removed.status).toBe(200);
    expect(removed.body.found).toBe(true);
    expect((await getSecret(brain, key)).found).toBe(false);
  } finally {
    vi.unstubAllEnvs();
  }
});
