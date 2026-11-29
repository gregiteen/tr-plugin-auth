/** Plan a stored token revocation. Active deployments can still use a token that Auth owns. */
import { listSecretsMeta } from './secrets-store.mjs';
import { getProvider, providerForKeyName } from './provider-catalog.mjs';
import { removalBlockers } from './secrets-prune.mjs';

export async function revokeStoredSecret(brainDir, key, { yes = false } = {}) {
  const row = (await listSecretsMeta(brainDir)).find((entry) => entry.key === key && entry.set);
  if (!row) throw new Error(`Secret not found: ${key}`);
  const provider = (row.provider && getProvider(row.provider)) || providerForKeyName(key);
  if (!provider?.rotation?.self_revoke) {
    const where = provider?.console_url ? `; delete it at ${provider.console_url}` : '';
    throw new Error(`${provider?.name || 'This provider'} declares no way to revoke a key with the key itself${where}`);
  }

  return {
    ok: !yes,
    planned: !yes,
    revoked: false,
    deleted: false,
    key,
    provider: provider.id,
    blockers: removalBlockers(row),
    aliases: row.shared_with.map((entry) => entry.key),
  };
}
