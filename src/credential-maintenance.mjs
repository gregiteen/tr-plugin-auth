import fs from 'node:fs';
import { isLeader } from './leader-election.mjs';
import { syncAllSecretAccounts } from './provider-account-sync.mjs';
import { rotateAuto } from './secrets-rotate.mjs';
import { appendAuditAsync, listRotationDue, listSecretsMeta, resolveSecretsPath } from './secrets-store.mjs';
import { removalBlockers } from './secrets-prune.mjs';

export async function runCredentialMaintenance(brainDir) {
  const started = performance.now();
  try {
    if (!fs.statSync(resolveSecretsPath(brainDir), { throwIfNoEntry: false })) {
      return { ok: true, status: 'no-store', checks: [], rotation: [] };
    }
    const { results } = await syncAllSecretAccounts(brainDir, { checkOnly: true, deadline: started + 480_000 });
    const live = new Map(results.filter((row) => row.liveness === 'valid').map((row) => [row.key, row.fingerprint]));
    const checks = results.map(({ fingerprint, ...report }) => report);
    const rejected = new Map(results.filter((row) => row.liveness === 'rejected').map((row) => [row.key, row.fingerprint]));
    if (rejected.size) {
      const rows = await listSecretsMeta(brainDir);
      const current = new Map(rows.map((row) => [row.key, row]));
      for (const check of checks.filter((row) => row.liveness === 'rejected')) {
        const row = current.get(check.key);
        if (!row?.fingerprint || !rejected.get(check.key)?.startsWith(row.fingerprint)) {
          check.liveness = 'inconclusive';
          check.reason = 'credential-changed-during-check';
          continue;
        }
        const reasons = removalBlockers(row);
        check.removal = { status: 'blocked', reasons };
        await appendAuditAsync(brainDir, {
          action: 'provider-rejection-confirmed', actor: 'credential-maintenance', key: check.key,
          provider: check.provider, blockers: reasons,
        });
      }
    }

    const due = (await listRotationDue(brainDir)).filter((row) => row.set);
    let authority = 'unchecked';
    const rotation = [];
    for (const row of due) {
      const { key } = row;
      let reason;
      if (!row.auto_rotate) reason = 'scheduled-rotation-disabled';
      else if (!live.has(key)) reason = 'liveness-not-verified';
      else if (row.shared_value) reason = 'local-alias-exists';
      else if (performance.now() >= started + 540_000) reason = 'rotation-time-budget-exhausted';
      else {
        if (authority === 'unchecked') {
          authority = await isLeader().then((leader) => leader ? 'leader' : 'follower', () => 'unknown');
        }
        if (authority !== 'leader') reason = authority === 'unknown' ? 'authority-unavailable' : 'follower';
      }
      if (reason) {
        rotation.push({ key, status: 'deferred', reason });
        continue;
      }

      try {
        const result = await rotateAuto(brainDir, key, { scheduled: true, expectedFingerprint: live.get(key) });
        rotation.push({
          key,
          status: result.ok ? 'rotated-overlap' : (result.deferred ? 'deferred' : 'failed'),
          reason: result.code || (result.ok ? 'previous-key-retained' : 'provider-rotation-failed'),
        });
      } catch {
        rotation.push({ key, status: 'failed', reason: 'rotation-unavailable' });
      }
    }
    const ok = checks.every((row) => row.liveness === 'valid' || row.reason === 'no-safe-probe') &&
      rotation.every((row) => row.status !== 'failed' && row.reason !== 'authority-unavailable');
    const hasGaps = checks.some((row) => row.liveness === 'inconclusive') || rotation.some((row) => row.status === 'deferred');
    return {
      ok, checks, rotation,
      summary: {
        rejected: checks.filter((row) => row.liveness === 'rejected').length,
        inconclusive: checks.filter((row) => row.liveness === 'inconclusive').length,
        rotation_failed: rotation.filter((row) => row.status === 'failed').length,
      },
      status: ok ? (hasGaps ? 'coverage-incomplete' : 'checked') : 'attention-required',
    };
  } catch {
    return { ok: false, status: 'store-unavailable' };
  }
}
