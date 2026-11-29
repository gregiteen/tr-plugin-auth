import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { setSecret, getSecret, updateSecretMeta } from '../src/secrets-store.mjs';
import { revokeStoredSecret } from '../src/provider-token-revoke.mjs';
import { getProvider } from '../src/provider-catalog.mjs';

const TOKEN = 'dop_v1_disposable_fixture_token';
const KEY = 'APP_DIGITALOCEAN_TOKEN';

describe('auth secret revoke', () => {
  let brain;
  let fetchImpl;
  const store = (key = KEY, provider = 'digitalocean') => setSecret(brain, key, TOKEN, {
    provider, skip_integration_research: true,
  });

  beforeEach(() => {
    brain = process.env.TR_SECRETS_BRAIN;
    vi.stubEnv('TR_SECRETS_PASSWORD', 'disposable-revocation-test-password');
    fetchImpl = vi.fn().mockRejectedValue(new Error('Unexpected provider request'));
    vi.stubGlobal('fetch', fetchImpl);
  });

  afterEach(() => {
    fs.rmSync(path.join(brain, 'config'), { force: true, recursive: true });
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('keeps the documented provider capability available for planning', () => {
    expect(getProvider('digitalocean').rotation.self_revoke).toEqual({
      url: 'https://cloud.digitalocean.com/v1/oauth/revoke',
      param: 'token',
      probe_url: 'https://api.digitalocean.com/v2/account',
    });
  });

  it('reports the inventory blockers for both the plan and an attempted apply', async () => {
    await store();
    expect(await revokeStoredSecret(brain, KEY)).toMatchObject({ ok: true, planned: true });
    const result = await revokeStoredSecret(brain, KEY, { yes: true });
    expect(result).toMatchObject({
      ok: false, planned: false, revoked: false, deleted: false,
      blockers: ['fleet-store-alias-inventory-incomplete', 'deployment-inventory-incomplete'],
    });
    expect(JSON.stringify(result)).not.toContain(TOKEN);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect((await getSecret(brain, KEY)).value).toBe(TOKEN);
  });

  it('reports a local alias even when that value was intentionally shared', async () => {
    await store();
    await store('OTHER_DIGITALOCEAN_TOKEN');
    await updateSecretMeta(brain, KEY, { shared_value_ok: true });
    await updateSecretMeta(brain, 'OTHER_DIGITALOCEAN_TOKEN', { shared_value_ok: true });
    const result = await revokeStoredSecret(brain, KEY, { yes: true });
    expect(result.blockers).toContain('local-alias-exists');
    expect(result.aliases).toEqual(['OTHER_DIGITALOCEAN_TOKEN']);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('refuses providers without a self-revoke endpoint', async () => {
    await store(KEY, 'stripe');
    await expect(revokeStoredSecret(brain, KEY, { yes: true })).rejects.toThrow(/declares no way to revoke.*dashboard\.stripe\.com/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('reports a missing key', async () => {
    await expect(revokeStoredSecret(brain, 'MISSING_TOKEN')).rejects.toThrow(/Secret not found/);
  });
});
