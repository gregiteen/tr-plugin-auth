/**
 * Auth-owned custody for the deploy wizard's remote credential hand-off.
 *
 * Core's deploy command never opens, copies or writes a secrets store. It asks
 * this owner to provision named keys onto a freshly reachable host:
 *   - only the keys the caller names are projected, never the whole store;
 *   - the projection travels over SSH stdin and merges into the remote .env
 *     managed block, so the remote's existing .env content and its own
 *     encrypted store are left untouched;
 *   - a missing store, key list or key, or a failed remote write, is a
 *     fail-closed outcome with a code and an action, never a silent skip;
 *   - no value appears in argv, logs or the returned outcome.
 */

import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolveSecretsPath, loadSecrets } from './secrets-store.mjs';
import { deployEnvToTarget, sshBaseArgs, sshDestination } from './secrets-remote-deploy.mjs';

const KEY_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

function fail(code, message, action, extra = {}) {
  return { ok: false, code, message, action, ...extra };
}

/**
 * Provision explicitly named keys onto one remote host.
 *
 * @param {string} brainDir local brain that owns the encrypted store
 * @param {{ host: string, user?: string, port?: number, sshOpts?: string[], remoteDir: string, filename?: string }} target
 * @param {{ keys?: string[] }} opts
 * @returns {Promise<{ ok: true, provisioned: boolean, keys: string[], count: number, remoteFile?: string, code?: string, message?: string, action?: string } | { ok: false, code: string, message: string, action: string }>}
 */
export async function provisionDeployTarget(brainDir, target, opts = {}) {
  if (!target?.host || !target?.remoteDir) {
    return fail('invalid-target', 'Deploy target needs a host and a remote directory.', 'Pass host and remoteDir.');
  }
  const keys = [...new Set((opts.keys || []).map(String))];
  if (!keys.length) {
    return { ok: true, provisioned: false, keys: [], count: 0, code: 'no-keys-selected',
      message: 'No credential keys were named for this host, so none were provisioned.',
      action: 'Name the keys to provision, then redeploy or run: total-recall auth secret remote deploy.' };
  }
  const invalid = keys.filter((k) => !KEY_NAME.test(k));
  if (invalid.length) {
    return fail('invalid-key-name', `Invalid credential key name(s): ${invalid.join(', ')}.`, 'Use environment-variable style names.');
  }
  if (!fs.existsSync(resolveSecretsPath(brainDir))) {
    return fail('store-missing', 'No local encrypted Auth store was found, so nothing can be provisioned securely.',
      `Store the credential(s) first: total-recall auth secret set ${keys[0]} (then rerun the deploy).`, { keys });
  }
  let stored;
  try { stored = await loadSecrets(brainDir); } catch (err) {
    return fail('store-unreadable', `The local Auth store could not be opened: ${err.message}`,
      'Unlock or repair the Auth store (total-recall auth --help), then rerun the deploy.', { keys });
  }
  const missing = keys.filter((k) => stored[k] == null || stored[k] === '');
  if (missing.length) {
    return fail('keys-missing', `Credential(s) not in the Auth store: ${missing.join(', ')}.`,
      `Store each with: total-recall auth secret set <KEY>, then rerun the deploy.`, { keys, missing });
  }
  const full = {
    name: 'deploy-wizard',
    host: target.host,
    user: target.user || 'root',
    port: target.port || 22,
    remotePath: target.remoteDir,
    filename: target.filename || '.env',
    sshOpts: target.sshOpts || [],
    includeGlobal: false,
  };
  try {
    const r = await deployEnvToTarget(brainDir, full, { keys, skipRestart: true });
    if (r.count !== keys.length) {
      return fail('projection-incomplete', 'The projection did not cover every named key, so nothing was left half-provisioned.',
        'Check each key is stored and unscoped to another repository, then rerun.', { keys });
    }
    return { ok: true, provisioned: true, keys: r.keys, count: r.count, remoteFile: r.remoteFile };
  } catch (err) {
    return fail('remote-write-failed', `Remote provisioning failed: ${String(err.message).slice(0, 300)}`,
      'Confirm SSH access to the host, then rerun the deploy.', { keys });
  }
}

/**
 * Run a fixed remote command with a secret on stdin. The command string must
 * not contain the secret; it is never placed in argv. Remote output goes to
 * the caller's terminal.
 *
 * @param {{ host: string, user?: string, port?: number, sshOpts?: string[] }} target
 * @param {string} remoteCommand
 * @param {{ stdin?: string }} opts
 */
export function runRemoteWithStdin(target, remoteCommand, opts = {}) {
  const args = [...sshBaseArgs({ ...target, user: target.user || 'root' }), sshDestination(target), remoteCommand];
  const r = spawnSync('ssh', args, { input: opts.stdin ?? '', stdio: ['pipe', 'inherit', 'inherit'] });
  if (r.error) return fail('remote-run-failed', `SSH failed: ${r.error.message}`, 'Confirm SSH access to the host.');
  if (r.status !== 0) return fail('remote-run-failed', `Remote command exited with ${r.status}.`, 'Read the remote output above and rerun.', { status: r.status });
  return { ok: true, status: 0 };
}
