import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setSecret, loadSecrets, saveSecrets, ensureMeta, META_KEY, listSecretsMeta } from '../src/secrets-store.mjs';
import { runProbe, removeDeadKeys, deadKeyAlert } from '../src/provider-account-sync.mjs';
import { rotateDueKeys, rotationDueAlert } from '../src/secrets-rotate.mjs';

let dir;
let savedPassword;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auth-key-health-'));
  savedPassword = process.env.TR_SECRETS_PASSWORD;
  process.env.TR_SECRETS_PASSWORD = 'key-health-fixture-password';
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
  if (savedPassword === undefined) delete process.env.TR_SECRETS_PASSWORD; else process.env.TR_SECRETS_PASSWORD = savedPassword;
});

const probeAnswering = (status) => async () => {
  // A probe reports any non-2xx as an invalid key; runProbe decides what that means.
  const out = { key_valid: status < 300, error: status < 300 ? null : `HTTP ${status}`, tracking_status: status < 300 ? 'ok' : 'error' };
  return out;
};

describe('runProbe: only a 401 is a rejection', () => {
  it('keeps key_valid false and marks a rejection on 401', async () => {
    const r = await runProbe(probeAnswering(401), 'v', { fetchStatuses: [401] });
    expect(r.key_valid).toBe(false);
    expect(r.rejected).toBe(true);
  });
  for (const status of [403, 429, 500, 503]) {
    it(`treats HTTP ${status} as unknown, never as a dead key`, async () => {
      const r = await runProbe(probeAnswering(status), 'v', { fetchStatuses: [status] });
      expect(r.key_valid).toBe(null);
      expect(r.rejected).toBe(false);
      expect(r.error).toMatch(new RegExp(`not a rejection: HTTP ${status}`));
    });
  }
  it('leaves a valid key valid', async () => {
    const r = await runProbe(probeAnswering(200), 'v', { fetchStatuses: [200] });
    expect(r.key_valid).toBe(true);
    expect(r.rejected).toBe(false);
  });
});

async function store(keys, { synced = [] } = {}) {
  for (const [key, value] of Object.entries(keys)) await setSecret(dir, key, value, { actor: 'test' });
  const secrets = ensureMeta(await loadSecrets(dir));
  secrets[META_KEY].mesh_synced = synced;
  await saveSecrets(dir, secrets);
}
const wasValid = (...keys) => keys.map((key) => ({ key, key_valid: true }));
const keysIn = async () => (await listSecretsMeta(dir)).filter((r) => r.set).map((r) => r.key).sort();

describe('removeDeadKeys', () => {
  it('removes a confirmed rejection the store owns and leaves everything else', async () => {
    await store({ DEAD_KEY: 'dead-value-1', GOOD_KEY: 'good-value-1', UNKNOWN_KEY: 'unknown-value-1' });
    const results = [
      { key: 'DEAD_KEY', rejected: true },
      { key: 'GOOD_KEY', rejected: false, key_valid: true },
      { key: 'UNKNOWN_KEY', rejected: false, key_valid: null },
    ];
    const out = await removeDeadKeys(dir, results, { leader: false, prior: wasValid('DEAD_KEY'), confirm: async () => ({ rejected: true, provider: 'telnyx' }) });
    expect(out.removed).toEqual([{ key: 'DEAD_KEY', provider: 'telnyx' }]);
    expect(await keysIn()).toEqual(['GOOD_KEY', 'UNKNOWN_KEY']);
  });

  it('keeps a key the second probe does not confirm', async () => {
    await store({ FLAKY_KEY: 'flaky-value-1' });
    const out = await removeDeadKeys(dir, [{ key: 'FLAKY_KEY', rejected: true }], { prior: wasValid('FLAKY_KEY'), confirm: async () => ({ rejected: false, error: 'HTTP 503' }) });
    expect(out.kept[0].reason).toMatch(/did not confirm .*HTTP 503/);
    expect(await keysIn()).toEqual(['FLAKY_KEY']);
  });

  it('keeps a dead value another key shares, as secret revoke does', async () => {
    await store({ DEAD_A: 'same-dead-value', DEAD_B: 'same-dead-value' });
    const out = await removeDeadKeys(dir, [{ key: 'DEAD_A', rejected: true }], { confirm: async () => assertNever() });
    expect(out.kept[0]).toEqual({ key: 'DEAD_A', reason: 'value shared with DEAD_B' });
    expect(await keysIn()).toEqual(['DEAD_A', 'DEAD_B']);
  });

  it('on a follower, leaves a leader-granted key for the leader; the leader removes it', async () => {
    await store({ GRANTED_KEY: 'granted-dead-1', OWN_KEY: 'own-dead-1' }, { synced: ['GRANTED_KEY'] });
    const results = [{ key: 'GRANTED_KEY', rejected: true }, { key: 'OWN_KEY', rejected: true }];
    const confirm = async () => ({ rejected: true });
    const prior = wasValid('GRANTED_KEY', 'OWN_KEY');
    const follower = await removeDeadKeys(dir, results, { leader: false, prior, confirm });
    expect(follower.left_for_leader.map((r) => r.key)).toEqual(['GRANTED_KEY']);
    expect(follower.removed.map((r) => r.key)).toEqual(['OWN_KEY']);
    expect(await keysIn()).toEqual(['GRANTED_KEY']);
    const leader = await removeDeadKeys(dir, [{ key: 'GRANTED_KEY', rejected: true }], { leader: true, prior, confirm });
    expect(leader.removed.map((r) => r.key)).toEqual(['GRANTED_KEY']);
    expect(await keysIn()).toEqual([]);
  });

  it('never removes a value its probe never accepted: it may not be a credential', async () => {
    await store({ OPERATOR_PHONE: '+15555550100', WAS_GOOD_KEY: 'was-good-1' });
    const results = [{ key: 'OPERATOR_PHONE', rejected: true }, { key: 'WAS_GOOD_KEY', rejected: true }];
    const prior = [{ key: 'OPERATOR_PHONE', key_valid: false, tracking_status: 'error' }, { key: 'WAS_GOOD_KEY', key_valid: true }];
    const out = await removeDeadKeys(dir, results, { prior, confirm: async () => ({ rejected: true }) });
    expect(out.kept).toEqual([{ key: 'OPERATOR_PHONE', reason: 'never validated by its probe; it may not be a credential, check and delete it by hand' }]);
    expect(out.removed.map((x) => x.key)).toEqual(['WAS_GOOD_KEY']);
    expect(await keysIn()).toEqual(['OPERATOR_PHONE']);
  });

  it('does nothing and probes nothing when no key was rejected', async () => {
    await store({ GOOD_KEY: 'good-value-2' });
    const out = await removeDeadKeys(dir, [{ key: 'GOOD_KEY', rejected: false }], { confirm: async () => assertNever() });
    expect(out).toEqual({ removed: [], left_for_leader: [], kept: [] });
  });
});

function assertNever() { throw new Error('must not be called'); }

describe('deadKeyAlert', () => {
  it('names keys, never values, and is silent when nothing is dead', () => {
    expect(deadKeyAlert({ removed: [], left_for_leader: [], kept: [] })).toBe(null);
    const alert = deadKeyAlert({ removed: [{ key: 'TELNYX_API_KEY' }], left_for_leader: [{ key: 'X', reason: 'r' }], kept: [] }, { node: 'macmini' });
    expect(alert.title).toBe('Auth: 2 dead key(s) on macmini');
    expect(alert.message).toMatch(/Removed .*TELNYX_API_KEY/);
    expect(alert.message).toMatch(/left for the mesh leader to remove: X/);
    expect(alert.severity).toBe('high');
  });
});

describe('rotateDueKeys', () => {
  const due = (rows) => async () => rows;
  const load = async () => ({ [META_KEY]: { mesh_synced: ['BETTER_AUTH_SECRET'] } });
  it('rotates only marked keys whose class needs no person, and that this store owns', async () => {
    const rows = [
      { key: 'JWT_SECRET', auto_rotate: true }, // self-generated, marked, owned
      { key: 'OPENROUTER_API_KEY', auto_rotate: false }, // provider API, not marked
      { key: 'STRIPE_SECRET_KEY', auto_rotate: true, provider: 'stripe' }, // browser only
      { key: 'BETTER_AUTH_SECRET', auto_rotate: true }, // self-generated, granted by the leader
    ];
    const rotated = [];
    const out = await rotateDueKeys('/unused', { listDue: due(rows), load, leader: false, rotate: async (_d, key) => { rotated.push(key); return { ok: true, method: 'self_generated' }; } });
    expect(rotated).toEqual(['JWT_SECRET']);
    expect(out.rotated).toEqual([{ key: 'JWT_SECRET', method: 'self_generated', revoked: null }]);
    const reasons = Object.fromEntries(out.manual.map((r) => [r.key, r.reason]));
    expect(reasons.OPENROUTER_API_KEY).toMatch(/not marked --auto-rotate/);
    expect(reasons.STRIPE_SECRET_KEY).toMatch(/provider_browser rotation needs a person/);
    expect(reasons.BETTER_AUTH_SECRET).toMatch(/the leader rotates it/);
  });
  it('on the leader, rotates a granted key too, and reports a failed rotation', async () => {
    const out = await rotateDueKeys('/unused', { listDue: due([{ key: 'BETTER_AUTH_SECRET', auto_rotate: true }]), load, leader: true, rotate: async () => ({ ok: false, error: 'export failed' }) });
    expect(out.failed).toEqual([{ key: 'BETTER_AUTH_SECRET', error: 'export failed' }]);
    expect(rotationDueAlert(out).severity).toBe('high');
  });
  it('sends nothing when nothing is due', () => {
    expect(rotationDueAlert({ rotated: [], failed: [], manual: [] })).toBe(null);
  });
});

describe('key_last_valid_at', () => {
  it('survives a later rejected sync, so a once-valid key can still be removed', async () => {
    const { updateSecretMeta } = await import('../src/secrets-store.mjs');
    await store({ ONCE_GOOD: 'once-good-1' });
    await updateSecretMeta(dir, 'ONCE_GOOD', { key_valid: true, key_last_valid_at: '2026-11-01T00:00:00.000Z' });
    await updateSecretMeta(dir, 'ONCE_GOOD', { key_valid: false });
    const prior = await listSecretsMeta(dir);
    expect(prior.find((r) => r.key === 'ONCE_GOOD').key_last_valid_at).toBe('2026-11-01T00:00:00.000Z');
    const out = await removeDeadKeys(dir, [{ key: 'ONCE_GOOD', rejected: true }], { prior, confirm: async () => ({ rejected: true }) });
    expect(out.removed.map((r) => r.key)).toEqual(['ONCE_GOOD']);
  });
});
