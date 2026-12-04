import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readKeychainPassword } from '../src/secrets-keychain.mjs';
import { getSecret, listSecretsMeta, resolveSecretsPath, saveSecrets } from '../src/secrets-store.mjs';

describe('native credential reads requiring a ready store', () => {
  let brain;
  const requireReady = { requireReady: true };

  beforeEach(() => {
    brain = fs.mkdtempSync(path.join(os.tmpdir(), 'auth-credential-readiness-'));
    vi.stubEnv('TR_SECRETS_PASSWORD', 'fixture-store-password');
    vi.stubEnv('TR_MASTER_PASSWORD', '');
    vi.stubEnv('TR_SECRETS_NO_KEYCHAIN', '1');
    vi.stubEnv('TR_SECRETS_NO_HOST_CARRIER', '1');
    vi.stubEnv('TR_ENV_FILE', path.join(brain, 'absent.env'));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    fs.rmSync(brain, { recursive: true, force: true });
  });

  it('distinguishes an uninitialized store from an initialized store missing the configured key', async () => {
    await expect(getSecret(brain, 'SCOPED_DECISION_KEY', requireReady)).rejects.toMatchObject({
      name: 'AuthStoreError', code: 'auth_store_uninitialized', stage: 'store_read',
    });
    await expect(listSecretsMeta(brain, requireReady)).rejects.toMatchObject({ code: 'auth_store_uninitialized' });
    await expect(getSecret(brain, 'SCOPED_DECISION_KEY')).resolves.toEqual({ found: false, key: 'SCOPED_DECISION_KEY' });
    await saveSecrets(brain, { DIFFERENT_PROJECT_KEY: 'fixture-only-credential' });
    await expect(getSecret(brain, 'SCOPED_DECISION_KEY', requireReady)).resolves.toEqual({ found: false, key: 'SCOPED_DECISION_KEY' });
  });

  it('distinguishes locked, unreadable and undecryptable stores', async () => {
    await saveSecrets(brain, {});
    vi.stubEnv('TR_SECRETS_PASSWORD', '');
    await expect(getSecret(brain, 'SCOPED_DECISION_KEY', requireReady)).rejects.toMatchObject({
      code: 'auth_store_locked', stage: 'store_unlock',
    });
    vi.stubEnv('TR_SECRETS_PASSWORD', 'wrong-fixture-store-password');
    await expect(getSecret(brain, 'SCOPED_DECISION_KEY', requireReady)).rejects.toMatchObject({
      code: 'auth_store_decrypt_failed', stage: 'store_decrypt', message: 'Failed to decrypt secrets store',
    });
    const file = resolveSecretsPath(brain);
    fs.unlinkSync(file);
    fs.mkdirSync(file);
    await expect(getSecret(brain, 'SCOPED_DECISION_KEY', requireReady)).rejects.toMatchObject({
      code: 'auth_store_unreadable', stage: 'store_read',
    });
  });

  it('fails at the audit stage without returning the configured credential or leaking a path', async () => {
    await saveSecrets(brain, { SCOPED_DECISION_KEY: 'fixture-only-credential' });
    fs.writeFileSync(path.join(brain, 'logs'), '');
    await expect(getSecret(brain, 'SCOPED_DECISION_KEY', requireReady)).rejects.toMatchObject({
      code: 'auth_audit_unavailable', stage: 'credential_audit', message: 'Could not record the Auth credential audit',
    });
  });

  it('reports a failed Keychain carrier separately from a missing item', () => {
    const onUnavailable = vi.fn();
    const options = { service: 'test-only-service', account: 'test', attempts: 1, onUnavailable };
    expect(readKeychainPassword({ ...options, run: () => ({ status: 44 }) })).toBeNull();
    expect(onUnavailable).not.toHaveBeenCalled();
    expect(readKeychainPassword({ ...options, run: () => ({ status: null, error: new Error('nonpublic helper detail') }) })).toBeNull();
    expect(onUnavailable).toHaveBeenCalledExactlyOnceWith();
  });
});
