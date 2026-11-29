import { secretValueFingerprint } from './secrets-store.mjs';

const readJson = async (baseUrl, path, token, fetchImpl) => {
  const response = await fetchImpl(`${baseUrl}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    redirect: 'error',
    signal: AbortSignal.timeout(12_000),
  });
  return response.ok ? response.json() : null;
};

/** Obtain the policy to copy before minting and verify the resulting overlapping key. */
export async function prepareOpenRouterOverlap(baseUrl, management, previous, fetchImpl) {
  const priorHash = secretValueFingerprint(previous);
  const [metadata, assignments] = await Promise.all([
    readJson(baseUrl, `/keys/${priorHash}`, management, fetchImpl),
    readJson(baseUrl, '/guardrails/assignments/keys?limit=100', management, fetchImpl),
  ]);
  const old = metadata?.data;
  if (!old || old.hash !== priorHash || old.disabled !== false || !old.workspace_id || !old.creator_user_id ||
      old.external_user != null || typeof old.include_byok_in_limit !== 'boolean' ||
      !(old.limit === null || (Number.isFinite(old.limit) && old.limit >= 0)) ||
      ![null, 'daily', 'weekly', 'monthly'].includes(old.limit_reset) ||
      (old.expires_at != null && !Number.isFinite(Date.parse(old.expires_at)))) return null;
  if (!Array.isArray(assignments?.data) || assignments.total_count !== assignments.data.length ||
      assignments.data.some((entry) => typeof entry?.key_hash !== 'string' || entry.key_hash === priorHash)) return null;

  const policy = {
    workspace_id: old.workspace_id,
    creator_user_id: old.creator_user_id,
    limit: old.limit,
    limit_reset: old.limit_reset,
    include_byok_in_limit: old.include_byok_in_limit,
    expires_at: old.expires_at ?? null,
  };
  return {
    policy,
    async verify(value, created) {
      const newHash = secretValueFingerprint(value);
      if (newHash === priorHash || created?.hash !== newHash || created.disabled !== false ||
          Object.entries(policy).some(([field, expected]) => (created[field] ?? null) !== expected)) return false;
      const current = (await readJson(baseUrl, '/key', value, fetchImpl))?.data;
      return current?.is_management_key === false && current.creator_user_id === old.creator_user_id;
    },
  };
}
