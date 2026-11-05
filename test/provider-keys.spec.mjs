import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setSecret, updateSecretMeta, listSecretsMeta, getSecret } from '../src/secrets-store.mjs';
import { rotateViaProviderApi, listProviderKeys, revokeProviderKey } from '../src/provider-api-rotation.mjs';
import { getProvider } from '../src/provider-catalog.mjs';
import { holdersOfFingerprint } from '../src/secrets-remote-deploy.mjs';
import { secretValueFingerprint } from '../src/secrets-store.mjs';

const provider = getProvider('openrouter');
const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

describe('provider key management', () => {
  let brain; const previous = process.env.TR_SECRETS_PASSWORD;
  beforeEach(() => { brain = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-provider-keys-')); process.env.TR_SECRETS_PASSWORD = 'test-only-password-for-aes-gcm'; });
  afterEach(() => { fs.rmSync(brain, { recursive: true, force: true }); if (previous === undefined) delete process.env.TR_SECRETS_PASSWORD; else process.env.TR_SECRETS_PASSWORD = previous; });
  const read = async (b, name) => { const found = await getSecret(b, name); return found?.found === false ? null : found?.value ?? found; };
  const rotate = (key, calls) => rotateViaProviderApi({
    brainDir: brain, key, managementKeyName: 'OPENROUTER_MANAGEMENT_KEY', recipe: provider.rotation.api, baseUrl: provider.rotation.api.base_url, readSecret: read,
    storeSecret: (b, name, value) => setSecret(b, name, value), listRows: listSecretsMeta,
    secretMeta: async (b, name) => (await listSecretsMeta(b)).find(row => row.key === name) || null,
    recordKeyId: (b, name, id) => updateSecretMeta(b, name, { provider_key_id: id }),
    fetchImpl: async (url, init = {}) => { calls.push(`${init.method || 'GET'} ${url}`); if (init.method === 'POST') return json({ key: 'sk-new', data: { hash: 'newhash' } }); return init.method ? json({}) : json({ data: [{ hash: secretValueFingerprint('sk-untracked') }] }); },
  });

  it('keeps the minted id and revokes the outgoing key, never the new one', async () => {
    await setSecret(brain, 'OPENROUTER_MANAGEMENT_KEY', 'mgmt'); await setSecret(brain, 'OPENROUTER_API_KEY', 'sk-old');
    await updateSecretMeta(brain, 'OPENROUTER_API_KEY', { provider_key_id: 'oldhash' });
    const calls = [];
    const result = await rotate('OPENROUTER_API_KEY', calls);
    expect(result.revoked).toEqual({ attempted: true, revoked: true });
    expect(calls.at(-1)).toBe('DELETE https://openrouter.ai/api/v1/keys/oldhash');
    expect((await listSecretsMeta(brain)).find(row => row.key === 'OPENROUTER_API_KEY').provider_key_id).toBe('newhash');
  });

  it('finds a key minted before ids were kept, by its digest', async () => {
    await setSecret(brain, 'OPENROUTER_MANAGEMENT_KEY', 'mgmt'); await setSecret(brain, 'OPENROUTER_API_KEY', 'sk-untracked');
    const calls = [];
    expect((await rotate('OPENROUTER_API_KEY', calls)).revoked.revoked).toBe(true);
    expect(calls.at(-1)).toBe(`DELETE https://openrouter.ai/api/v1/keys/${secretValueFingerprint('sk-untracked')}`);
  });

  it('does not revoke a value another store name still holds', async () => {
    await setSecret(brain, 'OPENROUTER_MANAGEMENT_KEY', 'mgmt'); await setSecret(brain, 'OPENROUTER_API_KEY', 'sk-old'); await setSecret(brain, 'JSN_OPENROUTER_API_KEY', 'sk-old');
    await updateSecretMeta(brain, 'OPENROUTER_API_KEY', { provider_key_id: 'oldhash' });
    const calls = [];
    const result = await rotate('OPENROUTER_API_KEY', calls);
    expect(result.revoked.attempted).toBe(false);
    expect(result.revoked.reason).toContain('JSN_OPENROUTER_API_KEY');
    expect(calls.some(call => call.startsWith('DELETE'))).toBe(false);
  });

  it('names remote keys holding a fingerprint without reading them out', () => {
    const remote = new Map([['A', { value: 'one' }], ['B', { value: 'two' }], ['C', { value: 'one' }]]);
    expect(holdersOfFingerprint(remote, secretValueFingerprint('one').slice(0, 12))).toEqual(['A', 'C']);
    expect(() => holdersOfFingerprint(remote, 'abc')).toThrow('at least 8');
  });

  it('lists without values, and refuses to revoke a stored or ambiguous key', async () => {
    await setSecret(brain, 'OPENROUTER_MANAGEMENT_KEY', 'mgmt'); await setSecret(brain, 'OPENROUTER_API_KEY', 'sk-live');
    await updateSecretMeta(brain, 'OPENROUTER_API_KEY', { provider_key_id: 'livehash0000' });
    const deleted = [];
    const fetchImpl = async (url, init = {}) => {
      if (init.method === 'DELETE') { deleted.push(url); return json({}); }
      return json({ data: [{ hash: 'livehash0000', name: 'live' }, { hash: 'stalehash000', name: 'stale', key: 'never-returned' }, { hash: 'stalehash999', name: 'other' }] });
    };
    const context = { brainDir: brain, provider, readSecret: read, listRows: listSecretsMeta, fetchImpl };
    const keys = await listProviderKeys(context);
    expect(keys.map(item => item.stored_as)).toEqual([['OPENROUTER_API_KEY'], [], []]);
    expect(JSON.stringify(keys)).not.toContain('never-returned');
    await expect(revokeProviderKey({ ...context, hash: 'livehash0000' })).rejects.toThrow('still holds');
    await expect(revokeProviderKey({ ...context, hash: 'stalehash' })).rejects.toThrow('matches 2');
    expect((await revokeProviderKey({ ...context, hash: 'stalehash000' })).ok).toBe(true);
    expect(deleted).toEqual(['https://openrouter.ai/api/v1/keys/stalehash000']);
  });
});
