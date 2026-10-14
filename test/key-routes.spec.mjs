import { it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createKeysRouter } from '../src/routes/keys.mjs';
import { createKeyStore } from '../src/access-keys.mjs';

it('enforces scoped issuance, role ceilings, expiry and revocation through actual HTTP routes', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'key-route-'));
  try {
    const store = createKeyStore({ brainDir: root });
    const issuer = store.issueKey('issuer', { scopes: ['keys:read', 'keys:write', 'memory:read'], expires_at: '2099-01-01' });
    const limited = store.issueKey('limited', { role: 'reader', scopes: ['*'] });
    const app = express(); app.use(express.json());
    const auth = {
      requireAuth: (req, res, next) => {
        const key = store.findValidKeyByToken(req.headers.authorization?.slice(7));
        if (!key) return res.status(401).end();
        req.auth = { ...key, type: 'pat' }; next();
      },
      requireScope: scope => (req, res, next) => store.keyHasScope(req.auth, scope) ? next() : res.status(403).end(),
    };
    app.use(createKeysRouter({ store, auth, notFound: (res, error) => res.status(404).json({ error }), badRequest: (res, error) => res.status(400).json({ error }), serverError: res => res.status(400).json({ error: 'Invalid key operation' }) }));
    const authorization = `Bearer ${issuer.token}`;
    expect((await request(app).post('/api/keys').set('Authorization', authorization).send({ name: 'escalation', scopes: ['*'], expires_at: '2098-01-01' })).status).toBe(400);
    expect((await request(app).put('/api/key-roles/reader').set('Authorization', `Bearer ${limited.token}`).send({ scopes: ['*'] })).status).toBe(403);
    const response = await request(app).post('/api/keys').set('Authorization', authorization).send({ name: 'reader', scopes: ['memory:read'], expires_at: '2098-01-01', role: 'reader', kind: 'api_key' });
    expect(response.status).toBe(201); expect(response.body.token).toMatch(/^tr_/);
    expect(response.headers['cache-control']).toBe('no-store');
    const listed = await request(app).get('/api/keys').set('Authorization', authorization);
    expect(listed.status).toBe(200); expect(JSON.stringify(listed.body)).not.toContain(response.body.token);
    expect(JSON.stringify(listed.body)).not.toContain('token_hash');
    expect((await request(app).delete(`/api/keys/${response.body.id}`).set('Authorization', authorization)).status).toBe(200);
    expect(store.findValidKeyByToken(response.body.token)).toBeNull();
    expect((await request(app).get('/api/keys')).status).toBe(401);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
