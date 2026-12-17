import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import { createSecretsRouter } from '../src/routes/secrets.mjs';
import * as secretsStore from '../src/secrets-store.mjs';
import * as secretsSync from '../src/secrets-sync.mjs';
import * as mesh from '../src/mesh.mjs';
import * as leaderElection from '../src/leader-election.mjs';
import * as throttled from '../src/throttled-fetch.mjs';

vi.mock('../src/secrets-store.mjs', () => ({
  listSecretsMeta: vi.fn(),
  getSecretsCatalog: vi.fn(),
}));

vi.mock('../src/secrets-sync.mjs', () => ({
  getSecretsChecksum: vi.fn(),
  syncFromLeader: vi.fn(),
}));

vi.mock('../src/mesh.mjs', () => ({
  getMeshPeers: vi.fn(),
  listProviders: vi.fn(() => []),
}));

vi.mock('../src/leader-election.mjs', () => ({
  getLeaderInfo: vi.fn(),
  isLeader: vi.fn(),
}));

vi.mock('../src/mesh-auth.mjs', () => ({
  getMeshSyncAuthorization: vi.fn(async () => 'Bearer mesh-token'),
  requireMeshSyncAuth: (_req, _res, next) => next(),
}));

vi.mock('../src/throttled-fetch.mjs', () => ({
  throttledFetch: vi.fn(),
}));

const app = express();
app.use(express.json());
app.use(createSecretsRouter({
  requireAuth: (_req, _res, next) => next(), requireScope: () => (_req, _res, next) => next(),
  verifyStepUpToken: () => ({ ok: false }), BRAIN_DIR: process.env.TR_SECRETS_BRAIN,
  ROOT: process.env.AGENT_DIR, resolveVaultFromQuery: () => process.env.AGENT_DIR,
  badRequest: (res, error) => res.status(400).json({ error }),
  notFound: (res, error) => res.status(404).json({ error }),
  serverError: (res, error) => res.status(500).json({ error: error.message }),
}));

describe('Secrets Routing API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(throttled.throttledFetch).mockReset();
  });

  it('GET /api/secrets/list returns meta list', async () => {
    vi.mocked(secretsStore.listSecretsMeta).mockResolvedValue([
      { key: 'TEST_KEY', set: true }
    ]);

    const res = await request(app).get('/api/secrets/list');

    expect(res.status).toBe(200);
    expect(res.body.keys).toEqual([{ key: 'TEST_KEY', set: true }]);
    expect(secretsStore.listSecretsMeta).toHaveBeenCalled();
  });

  it('GET /api/secrets/sync/status compares checksums with peers', async () => {
    vi.mocked(secretsSync.getSecretsChecksum).mockReturnValue('leader-hash');
    vi.mocked(mesh.getMeshPeers).mockReturnValue([
      { hostname: 'node-1.mesh', ip: '100.64.0.2', online: true }
    ]);

    // Mock fetch for checksum check
    vi.mocked(throttled.throttledFetch).mockResolvedValue({
      ok: true,
      json: async () => ({ checksum: 'leader-hash' })
    });

    const res = await request(app).get('/api/secrets/sync/status');

    expect(res.status).toBe(200);
    expect(res.body.localChecksum).toBe('leader-hash');
    expect(res.body.nodes).toEqual([
      { hostname: 'node-1.mesh', ip: '100.64.0.2', status: 'synced', checksum: 'leader-hash' }
    ]);
  });

  it('POST /api/secrets/sync/trigger fires triggers to followers', async () => {
    vi.mocked(mesh.getMeshPeers).mockReturnValue([
      { hostname: 'node-1.mesh', ip: '100.64.0.2', online: true }
    ]);

    vi.mocked(throttled.throttledFetch).mockResolvedValue({
      ok: true
    });

    const res = await request(app).post('/api/secrets/sync/trigger');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.results).toEqual([
      { hostname: 'node-1.mesh', ip: '100.64.0.2', success: true }
    ]);
    expect(throttled.throttledFetch).toHaveBeenCalledWith('http://100.64.0.2:3000/api/secrets/sync/trigger-pull', expect.any(Object), 10_000);
  });

  it('POST /api/secrets/sync/trigger-pull handles pull trigger on followers', async () => {
    vi.mocked(secretsSync.syncFromLeader).mockResolvedValue({ ok: true, granted: 1, updated: 1, removed: 0 });

    const res = await request(app)
      .post('/api/secrets/sync/trigger-pull')
      .set('X-Forwarded-For', '100.64.0.2'); // simulates mesh request

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(secretsSync.syncFromLeader).toHaveBeenCalledWith({ dir: process.env.TR_SECRETS_BRAIN });
  });

  it('returns a controlled error when the leader is unavailable', async () => {
    vi.mocked(secretsSync.syncFromLeader).mockResolvedValue({ ok: false, error: 'Pinned Mesh leader address or port unavailable' });
    const res = await request(app).post('/api/secrets/sync/trigger-pull');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/leader address or port/);
  });
});
