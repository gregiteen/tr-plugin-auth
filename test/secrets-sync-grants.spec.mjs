import { describe, expect, it, beforeEach, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-grant-sync-'));

// Host-bound modules are replaced; this spec exercises the real store.
vi.mock('../src/leader-election.mjs', () => ({ getLeaderInfo: async () => ({ ip: '100.64.0.1' }), isLeader: async () => false }));
vi.mock('../src/mesh-auth.mjs', () => ({ getMeshSyncAuthorization: async () => 'Bearer x' }));
vi.mock('../src/config.mjs', () => ({ brainDir: dir }));
vi.mock('../src/throttled-fetch.mjs', () => ({ throttledFetch: async () => ({ ok: false, status: 500 }) }));

process.env.TR_SECRETS_PASSWORD = 'test-master-password';
const { syncGrantedSecrets, secretsSyncMode, syncFromLeader } = await import('../src/secrets-sync.mjs');
const { loadSecrets, saveSecrets } = await import('../src/secrets-store.mjs');

function leader(grants) {
  return async (url) => {
    const u = String(url);
    if (u.endsWith('/api/secrets/mesh')) return { ok: true, status: 200, json: async () => ({ keys: Object.keys(grants) }) };
    const key = decodeURIComponent(u.split('/api/secrets/mesh/')[1]);
    return key in grants ? { ok: true, status: 200, json: async () => ({ value: grants[key] }) } : { ok: false, status: 404, json: async () => ({}) };
  };
}

describe('grant-based node sync', () => {
  beforeEach(async () => {
    // Each case initializes an isolated store; unversioned overwrites are refused.
    fs.rmSync(dir, { recursive: true, force: true });
    await saveSecrets(dir, { LOCAL_ONLY: 'mine' });
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('merges granted keys and leaves the node\'s own secrets alone', async () => {
    const result = await syncGrantedSecrets('100.64.0.1', { dir, fetchImpl: leader({ A: '1', B: '2' }) });
    expect(result).toEqual({ granted: 2, updated: 2, removed: 0 });
    const secrets = await loadSecrets(dir);
    expect(secrets).toMatchObject({ A: '1', B: '2', LOCAL_ONLY: 'mine' });
  });

  it('removes a key whose grant was revoked, but never a local-only key', async () => {
    await syncGrantedSecrets('100.64.0.1', { dir, fetchImpl: leader({ A: '1', B: '2' }) });
    const result = await syncGrantedSecrets('100.64.0.1', { dir, fetchImpl: leader({ A: '1' }) });
    expect(result.removed).toBe(1);
    const secrets = await loadSecrets(dir);
    expect(secrets.B).toBeUndefined();
    expect(secrets).toMatchObject({ A: '1', LOCAL_ONLY: 'mine' });
  });

  it('never deletes a key the node already held when its grant is revoked', async () => {
    await saveSecrets(dir, { ...await loadSecrets(dir), OWNED: 'own-value' });
    await syncGrantedSecrets('100.64.0.1', { dir, fetchImpl: leader({ OWNED: 'leader-value', FETCHED: 'x' }) });
    const result = await syncGrantedSecrets('100.64.0.1', { dir, fetchImpl: leader({}) });
    expect(result.removed).toBe(1);
    const secrets = await loadSecrets(dir);
    expect(secrets.FETCHED).toBeUndefined();
    expect(secrets.OWNED).toBe('leader-value');
    expect(secrets.LOCAL_ONLY).toBe('mine');
  });

  it('updates a rotated value', async () => {
    await syncGrantedSecrets('100.64.0.1', { dir, fetchImpl: leader({ A: '1' }) });
    const result = await syncGrantedSecrets('100.64.0.1', { dir, fetchImpl: leader({ A: 'rotated' }) });
    expect(result.updated).toBe(1);
    expect((await loadSecrets(dir)).A).toBe('rotated');
  });

  it('reaches the leader on the leader\'s port, not this node\'s', async () => {
    const seen = [];
    const fetchImpl = async (url) => { seen.push(String(url)); return leader({})(url); };
    await syncGrantedSecrets('100.64.0.1', { dir, fetchImpl, port: 3900 });
    expect(seen[0]).toBe('http://100.64.0.1:3900/api/secrets/mesh');
  });

  it('explicit follower sync uses the leader port and keeps local keys', async () => {
    const seen = [];
    const fetchImpl = async (url) => { seen.push(String(url)); return leader({ A: '1' })(url); };
    const result = await syncFromLeader({ dir, leaderCheck: async () => false,
      resolveLeader: async () => ({ ip: '100.64.0.1', port: 3900 }),
      sync: (ip, options) => syncGrantedSecrets(ip, { ...options, fetchImpl }) });
    expect(result).toEqual({ ok: true, granted: 1, updated: 1, removed: 0 });
    expect(seen[0]).toBe('http://100.64.0.1:3900/api/secrets/mesh');
    expect(await loadSecrets(dir)).toMatchObject({ A: '1', LOCAL_ONLY: 'mine' });
  });

  it('explicit sync never pulls on the leader or guesses an unresolved port', async () => {
    const sync = vi.fn();
    expect(await syncFromLeader({ dir, leaderCheck: async () => true, sync })).toEqual({ ok: true, skipped: 'leader' });
    expect(await syncFromLeader({ dir, leaderCheck: async () => false,
      resolveLeader: async () => ({ ip: '100.64.0.1' }), sync })).toMatchObject({ ok: false });
    expect(sync).not.toHaveBeenCalled();
  });

  it('names the address when the leader does not answer', async () => {
    const down = async () => { throw Object.assign(new Error('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); };
    await expect(syncGrantedSecrets('100.64.0.1', { dir, fetchImpl: down, port: 3900 }))
      .rejects.toThrow('No Total Recall server answered at http://100.64.0.1:3900/api/secrets/mesh: ECONNREFUSED');
  });

  it('changes nothing when the leader is unreachable', async () => {
    await syncGrantedSecrets('100.64.0.1', { dir, fetchImpl: leader({ A: '1' }) });
    const down = async () => {
      throw new Error('ECONNREFUSED');
    };
    await expect(syncGrantedSecrets('100.64.0.1', { dir, fetchImpl: down })).rejects.toThrow('ECONNREFUSED');
    expect((await loadSecrets(dir)).A).toBe('1');
  });

  it('changes nothing when the leader fails partway through the fetch', async () => {
    await syncGrantedSecrets('100.64.0.1', { dir, fetchImpl: leader({ A: '1', B: '2' }) });
    const flaky = async (url) => {
      const u = String(url);
      if (u.endsWith('/api/secrets/mesh')) return { ok: true, status: 200, json: async () => ({ keys: ['A'] }) };
      return { ok: false, status: 500, json: async () => ({}) };
    };
    await expect(syncGrantedSecrets('100.64.0.1', { dir, fetchImpl: flaky })).rejects.toThrow('500');
    expect(await loadSecrets(dir)).toMatchObject({ A: '1', B: '2' });
  });

  it('refuses a leader address outside the mesh range', async () => {
    await expect(syncGrantedSecrets('8.8.8.8', { dir, fetchImpl: leader({}) })).rejects.toThrow('CGNAT');
  });

  it('uses only mesh identity grants', () => {
    expect(secretsSyncMode({})).toBe('mesh-identity');
    expect(() => secretsSyncMode({ TR_SECRETS_SYNC_MODE: 'legacy' })).toThrow(/Only explicit mesh identity/);
    expect(secretsSyncMode({ TR_SECRETS_SYNC_MODE: 'mesh-identity' })).toBe('mesh-identity');
  });

  it('fetches granted keys concurrently, never more than a handful at once', async () => {
    const names = Array.from({ length: 30 }, (_, i) => `K${i}`);
    let active = 0, peak = 0;
    const slowLeader = async (url) => {
      const u = String(url);
      if (u.endsWith('/api/secrets/mesh')) return { ok: true, status: 200, json: async () => ({ keys: names }) };
      active += 1; peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active -= 1;
      return { ok: true, status: 200, json: async () => ({ value: `v-${u.split('/').pop()}` }) };
    };
    const result = await syncGrantedSecrets('100.64.0.1', { dir, fetchImpl: slowLeader, port: 3900 });
    expect(result.granted).toBe(30);
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(8);
    expect((await loadSecrets(dir)).K29).toBe('v-K29');
  });
});
