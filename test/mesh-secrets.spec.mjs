import { describe, expect, it, beforeEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// The binding loads the host runtime at import; these specs inject their own
// identity and policy behavior, so the real mesh plugin is not needed.
vi.mock('../src/mesh-identity.mjs', () => ({
  identifyCaller: async () => null,
  isKeyAllowed: async () => false,
  allowedKeys: async () => [],
  loadPolicy: async () => ({ grants: [] }),
}));

const { createMeshIdentityMiddleware, createMeshListHandler, createMeshSecretHandler, getMeshSecret, expandRepoGrants } = await import('../src/mesh-secrets.mjs');

function fakeRes() {
  const res = { headers: {}, statusCode: 200, body: null };
  res.set = (k, v) => ((res.headers[k] = v), res);
  res.status = (code) => ((res.statusCode = code), res);
  res.json = (body) => ((res.body = body), res);
  return res;
}

describe('leader side', () => {
  const beta = { node: 'beta', user: null, tags: [] };

  it('refuses a caller the mesh cannot identify', async () => {
    const res = fakeRes();
    let nexted = false;
    await createMeshIdentityMiddleware({ identify: async () => null })({ socket: { remoteAddress: '8.8.8.8' } }, res, () => (nexted = true));
    expect(res.statusCode).toBe(403);
    expect(nexted).toBe(false);
  });

  it('attaches the identity for a known machine', async () => {
    const req = { socket: { remoteAddress: '100.64.0.2' } };
    let nexted = false;
    await createMeshIdentityMiddleware({ identify: async () => beta })(req, fakeRes(), () => (nexted = true));
    expect(nexted).toBe(true);
    expect(req.meshIdentity).toBe(beta);
  });

  it('releases a granted secret and audits as the calling node', async () => {
    let call;
    const handler = createMeshSecretHandler({
      brainDir: os.tmpdir(),
      policyFor: async () => ({}),
      allowed: async () => true,
      read: async (...args) => ((call = args), { found: true, value: 'v1' }),
    });
    const res = fakeRes();
    await handler({ params: { key: 'K' }, meshIdentity: beta }, res);
    expect(res.body).toEqual({ key: 'K', value: 'v1' });
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(call[2].actor).toBe('mesh:beta');
  });

  it('denies a key without a grant and never reads the store', async () => {
    let read = false;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-deny-'));
    const handler = createMeshSecretHandler({
      brainDir: dir,
      policyFor: async () => ({}),
      allowed: async () => false,
      read: async () => ((read = true), { found: true, value: 'x' }),
    });
    const res = fakeRes();
    await handler({ params: { key: 'K' }, meshIdentity: beta }, res);
    expect(res.statusCode).toBe(403);
    expect(read).toBe(false);
    expect(JSON.stringify(res.body)).not.toContain('x"');
  });

  it('cannot list or fetch a witness custody key even with wildcard authorization', async () => {
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tr-mesh-witness-'));
    vi.stubEnv('TR_SECRETS_BRAIN',dir);
    vi.stubEnv('TR_SECRETS_PASSWORD','disposable-mesh-witness-test-only');
    vi.stubEnv('TR_SECRETS_NO_KEYCHAIN','1');
    try {
      const {saveSecrets}=await import('../src/secrets-gateway.mjs');
      const {listSecretsMeta}=await import('../src/secrets-store.mjs');
      const {provisionCheckpointWitnessKey}=await import('../src/checkpoint-witness-signer.mjs');
      await saveSecrets(dir,{ordinary:'fixture'});
      await provisionCheckpointWitnessKey({keyRef:'witness',workspaceId:'media-player',authorizeCustody:()=>true});
      const listed=fakeRes();
      await createMeshListHandler({brainDir:dir,policyFor:async()=>({}),keysFor:async()=>(await listSecretsMeta(dir)).map(e=>e.key),filter:async(_id,keys)=>keys})({meshIdentity:beta},listed);
      expect(listed.body.keys).toEqual(['ordinary']);
      const requested=fakeRes();
      await createMeshSecretHandler({brainDir:dir,policyFor:async()=>({}),allowed:async()=>true})({params:{key:'witness'},meshIdentity:beta},requested);
      expect(requested.statusCode).toBe(404);
      expect(requested.body.value).toBeUndefined();
    } finally {vi.unstubAllEnvs();fs.rmSync(dir,{recursive:true,force:true});}
  });

  it('returns 404 for a granted key that does not exist', async () => {
    const handler = createMeshSecretHandler({ brainDir: os.tmpdir(), policyFor: async () => ({}), allowed: async () => true, read: async () => ({ found: false }) });
    const res = fakeRes();
    await handler({ params: { key: 'K' }, meshIdentity: beta }, res);
    expect(res.statusCode).toBe(404);
  });

  it('lists only key names the caller may read', async () => {
    const handler = createMeshListHandler({
      brainDir: os.tmpdir(),
      policyFor: async () => ({}),
      keysFor: async () => ['A', 'B'],
      filter: async (_id, names) => names.filter((n) => n === 'A'),
    });
    const res = fakeRes();
    await handler({ meshIdentity: beta }, res);
    expect(res.body).toEqual({ keys: ['A'] });
  });
});

describe('node side cache', () => {
  let dir;
  let clock;
  const now = () => clock;
  const ok = (value) => async () => ({ ok: true, status: 200, json: async () => ({ value }) });
  const status = (code) => async () => ({ ok: false, status: code, json: async () => ({}) });
  const down = async () => {
    throw new Error('ECONNREFUSED');
  };
  const opts = (fetchImpl) => ({ leaderIp: '100.64.0.1', configDir: dir, fetchImpl, now });

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-cache-'));
    clock = 1_000_000;
  });

  it('fetches from the leader, then serves fresh cache without calling it', async () => {
    expect(await getMeshSecret('K', opts(ok('s3cret')))).toEqual({ value: 's3cret', source: 'leader' });
    expect(await getMeshSecret('K', opts(down))).toEqual({ value: 's3cret', source: 'cache' });
  });

  it('keeps serving the cached value when the leader is down after expiry', async () => {
    await getMeshSecret('K', opts(ok('s3cret')));
    clock += 60 * 60_000;
    expect(await getMeshSecret('K', opts(down))).toEqual({ value: 's3cret', source: 'stale-cache' });
  });

  it('refreshes an expired entry when the leader answers', async () => {
    await getMeshSecret('K', opts(ok('old')));
    clock += 60 * 60_000;
    expect(await getMeshSecret('K', opts(ok('new')))).toEqual({ value: 'new', source: 'leader' });
  });

  it('throws when the leader is down and nothing is cached', async () => {
    await expect(getMeshSecret('K', opts(down))).rejects.toThrow('ECONNREFUSED');
  });

  it('purges the entry when the leader revokes it, even though it is cached', async () => {
    await getMeshSecret('K', opts(ok('s3cret')));
    clock += 60 * 60_000;
    await expect(getMeshSecret('K', opts(status(403)))).rejects.toThrow('refused');
    await expect(getMeshSecret('K', opts(down))).rejects.toThrow('ECONNREFUSED');
  });

  it('does not store values in plaintext and creates private files', async () => {
    await getMeshSecret('K', opts(ok('PLAINTEXT-MARKER')));
    const blob = fs.readFileSync(path.join(dir, 'mesh-secret-cache.enc'));
    expect(blob.includes('PLAINTEXT-MARKER')).toBe(false);
    expect(fs.statSync(path.join(dir, 'mesh-secret-cache.enc')).mode & 0o077).toBe(0);
    expect(fs.statSync(path.join(dir, 'mesh-cache.key')).mode & 0o077).toBe(0);
  });

  it('treats a tampered cache as empty instead of failing', async () => {
    await getMeshSecret('K', opts(ok('s3cret')));
    fs.appendFileSync(path.join(dir, 'mesh-secret-cache.enc'), 'junk');
    clock += 60 * 60_000;
    await expect(getMeshSecret('K', opts(down))).rejects.toThrow('ECONNREFUSED');
  });
});

describe('repo grants', () => {
  const rows = [
    { key: 'STRIPE_KEY', repos: ['portfolio-site'] },
    { key: 'TELNYX_KEY', repos: ['portfolio-site', 'gro-crm'] },
    { key: 'OTHER_APP_KEY', repos: ['festech.live'] },
    { key: 'UNBOUND', repos: [] },
  ];

  it('expands repo:<name> into the keys bound to that repository', () => {
    const policy = { grants: [{ node: 'macmini', keys: ['repo:portfolio-site', 'github_token'] }] };
    expect(expandRepoGrants(policy, rows).grants[0].keys).toEqual(['STRIPE_KEY', 'TELNYX_KEY', 'github_token']);
  });

  it('grants nothing for a repository no key is bound to, and leaves other patterns alone', () => {
    const policy = { grants: [{ node: 'a', keys: ['repo:nope', 'GITHUB_*'] }] };
    expect(expandRepoGrants(policy, rows).grants[0].keys).toEqual(['GITHUB_*']);
  });

  it('never exposes unbound keys through a repo grant', () => {
    const out = expandRepoGrants({ grants: [{ node: 'a', keys: ['repo:portfolio-site', 'repo:gro-crm'] }] }, rows);
    expect(out.grants[0].keys).not.toContain('UNBOUND');
    expect(out.grants[0].keys).not.toContain('OTHER_APP_KEY');
  });
});
