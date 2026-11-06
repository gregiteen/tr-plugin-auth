import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setSecret, listSecretsMeta, updateSecretMeta } from '../src/secrets-store.mjs';
import { revokeStoredSecret } from '../src/provider-token-revoke.mjs';
import { getProvider } from '../src/provider-catalog.mjs';

const TOKEN = 'dop_v1_fixture_value_that_must_never_appear_in_a_result';
const reply = (status) => ({ ok: status < 400, status, json: async () => ({}) });

/** A provider that accepts the token until `revoked` is set. */
function provider({ revokeWorks = true, statusAfter = null } = {}) {
  const calls = [];
  let revoked = false;
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method || 'GET', headers: init.headers || {}, body: init.body ? String(init.body) : '' });
    if (init.method === 'POST') {
      if (revokeWorks) revoked = true;
      return reply(200);
    }
    if (statusAfter !== null && calls.some((call) => call.method === 'POST')) {
      if (statusAfter === 'unreachable') throw new Error('network down');
      return reply(statusAfter);
    }
    return reply(revoked ? 401 : 200);
  };
  return { calls, fetchImpl };
}

describe('auth secret revoke', () => {
  let brain; const previous = process.env.TR_SECRETS_PASSWORD;
  beforeEach(() => { brain = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-token-revoke-')); process.env.TR_SECRETS_PASSWORD = 'test-only-password-for-aes-gcm'; });
  afterEach(() => { fs.rmSync(brain, { recursive: true, force: true }); if (previous === undefined) delete process.env.TR_SECRETS_PASSWORD; else process.env.TR_SECRETS_PASSWORD = previous; });

  const stored = async (key = 'APP_DIGITALOCEAN_TOKEN', value = TOKEN) => {
    await setSecret(brain, key, value);
    await updateSecretMeta(brain, key, { provider: 'digitalocean' });
  };
  const has = async (key) => (await listSecretsMeta(brain)).some((row) => row.key === key);
  const revoke = (fake, options = {}) => revokeStoredSecret(brain, 'APP_DIGITALOCEAN_TOKEN', { yes: true, fetchImpl: fake.fetchImpl, sleep: async () => {}, ...options });

  it('declares the DigitalOcean endpoint and how to prove the result', () => {
    expect(getProvider('digitalocean').rotation.self_revoke).toEqual({
      url: 'https://cloud.digitalocean.com/v1/oauth/revoke',
      param: 'token',
      probe_url: 'https://api.digitalocean.com/v2/account',
    });
  });

  it('sends nothing without --yes', async () => {
    await stored();
    const fake = provider();
    const result = await revoke(fake, { yes: false });
    expect(result).toMatchObject({ ok: true, planned: true, key: 'APP_DIGITALOCEAN_TOKEN', provider: 'digitalocean' });
    expect(fake.calls).toEqual([]);
    expect(await has('APP_DIGITALOCEAN_TOKEN')).toBe(true);
  });

  it('revokes in a form body, proves the provider rejects it, then removes the store entry', async () => {
    await stored();
    const fake = provider();
    const result = await revoke(fake);
    expect(result).toMatchObject({ ok: true, revoked: true, deleted: true, already_rejected: false });
    const post = fake.calls.find((call) => call.method === 'POST');
    expect(post.url).toBe('https://cloud.digitalocean.com/v1/oauth/revoke');
    expect(post.url).not.toContain(TOKEN);
    expect(post.body).toBe(`token=${TOKEN}`);
    expect(post.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(await has('APP_DIGITALOCEAN_TOKEN')).toBe(false);
    expect(JSON.stringify(result)).not.toContain(TOKEN);
  });

  it('keeps the store entry when the provider says yes but still accepts the token', async () => {
    await stored();
    const fake = provider({ revokeWorks: false });
    const result = await revoke(fake);
    expect(result).toMatchObject({ ok: false, revoked: false, request_status: 200, probe_status: 200 });
    expect(result.console_url).toContain('cloud.digitalocean.com');
    expect(await has('APP_DIGITALOCEAN_TOKEN')).toBe(true);
    expect(JSON.stringify(result)).not.toContain(TOKEN);
  });

  it('does not mistake an outage after the request for a revoked token', async () => {
    await stored();
    const fake = provider({ statusAfter: 'unreachable' });
    const result = await revoke(fake);
    expect(result).toMatchObject({ ok: false, revoked: false, probe_status: null });
    expect(await has('APP_DIGITALOCEAN_TOKEN')).toBe(true);
  });

  it('does not mistake a firewall refusal for a revoked token', async () => {
    await stored();
    const fake = provider({ statusAfter: 403 });
    const result = await revoke(fake);
    expect(result).toMatchObject({ ok: false, revoked: false, probe_status: 403 });
    expect(await has('APP_DIGITALOCEAN_TOKEN')).toBe(true);
  });

  it('sends no revoke when it cannot tell whether the token is live', async () => {
    await stored();
    const calls = [];
    const fetchImpl = async (url, init = {}) => { calls.push(init.method || 'GET'); throw new Error('network down'); };
    await expect(revoke({ fetchImpl })).rejects.toThrow(/nothing was revoked/);
    expect(calls).not.toContain('POST');
    expect(await has('APP_DIGITALOCEAN_TOKEN')).toBe(true);
  });

  it('removes an entry the provider already rejects, without a request', async () => {
    await stored();
    const calls = [];
    const fetchImpl = async (url, init = {}) => { calls.push(init.method || 'GET'); return reply(401); };
    const result = await revoke({ fetchImpl });
    expect(result).toMatchObject({ ok: true, revoked: true, already_rejected: true });
    expect(calls).not.toContain('POST');
    expect(await has('APP_DIGITALOCEAN_TOKEN')).toBe(false);
  });

  it('refuses when another store key holds the same value, naming it and not the value', async () => {
    await stored();
    await stored('OTHER_DIGITALOCEAN_TOKEN');
    const fake = provider();
    const failure = await revoke(fake).catch((error) => error);
    expect(failure.message).toMatch(/OTHER_DIGITALOCEAN_TOKEN hold the same value/);
    expect(failure.message).not.toContain(TOKEN);
    expect(fake.calls).toEqual([]);
    expect(await has('APP_DIGITALOCEAN_TOKEN')).toBe(true);
  });

  it('refuses a provider with no such endpoint and says where to go instead', async () => {
    await setSecret(brain, 'APP_DIGITALOCEAN_TOKEN', TOKEN);
    await updateSecretMeta(brain, 'APP_DIGITALOCEAN_TOKEN', { provider: 'stripe' });
    const fake = provider();
    await expect(revoke(fake)).rejects.toThrow(/declares no way to revoke.*dashboard\.stripe\.com/);
    expect(fake.calls).toEqual([]);
  });

  it('reports a missing key', async () => {
    await expect(revoke(provider())).rejects.toThrow(/Secret not found/);
  });
});
