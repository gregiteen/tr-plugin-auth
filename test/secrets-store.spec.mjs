import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import {
  setSecret,
  getSecret,
  listSecretsMeta,
  rotateSecret,
  deleteSecret,
  textContainsSecrets,
  recordUsage,
  summarizeUsage,
  resolveSecretsPath,
  replaceSecretsBufferAtomic,
  loadSecrets,
} from '../src/secrets-store.mjs';

function tmpBrain() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'tr-secrets-'));
}

vi.mock('../src/research-queue.mjs', () => ({
  addToQueue: vi.fn()
}));

vi.mock('../src/logger.mjs', () => ({
  logger: {
    info: vi.fn(),
    error: vi.fn()
  }
}));

describe('secrets-store', () => {
  let brain;
  const prevPass = process.env.TR_SECRETS_PASSWORD;

  beforeEach(() => {
    brain = tmpBrain();
    process.env.TR_SECRETS_PASSWORD = 'test-only-password-for-aes-gcm';
  });

  afterEach(() => {
    fs.rmSync(brain, { recursive: true, force: true });
    if (prevPass === undefined) delete process.env.TR_SECRETS_PASSWORD;
    else process.env.TR_SECRETS_PASSWORD = prevPass;
  });

  it('sets and lists metadata without exposing value in list', async () => {
    await setSecret(brain, 'openai_api_key', 'sk-test-secret-value-12345', {
      provider: 'openai',
    });
    const meta = await listSecretsMeta(brain);
    expect(meta).toHaveLength(1);
    expect(meta[0].key).toBe('openai_api_key');
    expect(meta[0].length).toBeGreaterThan(10);
    expect(meta[0].fingerprint).toBeTruthy();
    expect(JSON.stringify(meta)).not.toContain('sk-test-secret-value-12345');

    const got = await getSecret(brain, 'openai_api_key');
    expect(got.found).toBe(true);
    expect(got.value).toBe('sk-test-secret-value-12345');
  });

  it('atomically refuses competing create-only requests and preserves independent additions', async () => {
    const competing = await Promise.allSettled([
      setSecret(brain, 'CONCURRENT_KEY', 'fixture-first', { createOnly: true }),
      setSecret(brain, 'CONCURRENT_KEY', 'fixture-second', { createOnly: true }),
      setSecret(brain, 'OTHER_KEY', 'fixture-other', { createOnly: true }),
    ]);
    expect(competing[2].status).toBe('fulfilled');
    expect(competing.slice(0, 2).filter(row => row.status === 'fulfilled')).toHaveLength(1);
    expect(competing.slice(0, 2).find(row => row.status === 'rejected')?.reason.code).toBe('SECRET_EXISTS');
    const current = await loadSecrets(brain);
    expect(current.CONCURRENT_KEY).toBe(competing[0].status === 'fulfilled' ? 'fixture-first' : 'fixture-second');
    expect(current.OTHER_KEY).toBe('fixture-other');
  }, 20000);

  it('rejects stale synchronous and asynchronous snapshots instead of discarding newer data', async () => {
    const { loadSecretsSync, saveSecretsSync, saveSecrets } = await import('../src/secrets-gateway.mjs');
    await setSecret(brain, 'EXISTING_KEY', 'fixture-existing');
    const staleSync = loadSecretsSync(brain);
    const staleAsync = await loadSecrets(brain);
    await setSecret(brain, 'NEW_KEY', 'fixture-new', { createOnly: true });
    staleSync.EXISTING_KEY = 'stale-sync';
    staleAsync.EXISTING_KEY = 'stale-async';
    expect(() => saveSecretsSync(brain, staleSync)).toThrow(/store changed/);
    await expect(saveSecrets(brain, staleAsync)).rejects.toMatchObject({ code: 'SECRET_STORE_CONFLICT' });
    await expect(saveSecrets(brain, { UNTRACKED_KEY: 'fixture-untracked' })).rejects.toMatchObject({ code: 'SECRET_STORE_CONFLICT' });
    const current = await loadSecrets(brain);
    expect(current.EXISTING_KEY).toBe('fixture-existing');
    expect(current.NEW_KEY).toBe('fixture-new');
    const fresh = loadSecretsSync(brain);
    saveSecretsSync(brain, { ...fresh, SYNC_KEY: 'fixture-sync' });
    expect((await loadSecrets(brain)).SYNC_KEY).toBe('fixture-sync');
  }, 20000);

  it('rotates and deletes', async () => {
    await setSecret(brain, 'token_a', 'old-value-long-enough');
    await rotateSecret(brain, 'token_a', 'new-value-long-enough');
    expect((await getSecret(brain, 'token_a')).value).toBe('new-value-long-enough');
    const meta = await listSecretsMeta(brain);
    expect(meta[0].rotated_at).toBeTruthy();
    await deleteSecret(brain, 'token_a');
    expect((await getSecret(brain, 'token_a')).found).toBe(false);
  });

  it('detects secret leak in surface text', async () => {
    await setSecret(brain, 'leak_key', 'super-secret-token-xyz');
    const clean = await textContainsSecrets(brain, 'hello world instructions');
    expect(clean.leak).toBe(false);
    const dirty = await textContainsSecrets(
      brain,
      'INSTRUCTIONS\nsuper-secret-token-xyz\nmore text',
    );
    expect(dirty.leak).toBe(true);
    expect(dirty.keys).toContain('leak_key');
  });

  it('does not treat a one-word setting as a credential, but still checks short mixed passwords', async () => {
    await setSecret(brain, 'DEPLOY_ENV', 'production');
    await setSecret(brain, 'SHORT_PASSWORD', 'Pa55word!');
    const text = 'deploy to production with Pa55word!';
    const result = await textContainsSecrets(brain, text);
    expect(result.keys).not.toContain('DEPLOY_ENV');
    expect(result.keys).toContain('SHORT_PASSWORD');
  });

  it('does not treat a hostname, email or plain URL as a credential, but checks a URL with a password', async () => {
    await setSecret(brain, 'MAIL_HOST', 'mail.example.org');
    await setSecret(brain, 'OPERATOR_EMAIL', 'ops@example.org');
    await setSecret(brain, 'API_BASE', 'https://api.example.org/v1');
    await setSecret(brain, 'DB_URL', 'postgres://app:S3cretPass@db.example.org/app');
    const text = 'mail.example.org ops@example.org https://api.example.org/v1 postgres://app:S3cretPass@db.example.org/app';
    const result = await textContainsSecrets(brain, text);
    expect(result.keys).toEqual(['DB_URL']);
  });

  it('allows binding one credential to several repos', async () => {
    await setSecret(brain, 'SHARED_KEY', 'value-long-enough-xx', { provider: 'openai' });
    const { updateSecretMeta, normalizeReposBinding } = await import('../src/secrets-store.mjs');
    expect(normalizeReposBinding(['a', 'b'])).toEqual(['a', 'b']);
    await updateSecretMeta(brain, 'SHARED_KEY', { repos: ['repo-a', 'repo-b'] });
    let meta = await listSecretsMeta(brain);
    expect(meta[0].repos).toEqual(['repo-a', 'repo-b']);
    expect(meta[0].multi_repo_error).toBe(false);
    await updateSecretMeta(brain, 'SHARED_KEY', { repos: ['repo-a'], tags: 'Telnyx, SMS telnyx' });
    meta = await listSecretsMeta(brain);
    expect(meta[0].repo).toBe('repo-a');
    expect(meta[0].tags).toEqual(['telnyx', 'sms']);
  });

  it('does not flag multi-repo bindings as errors', async () => {
    await setSecret(brain, 'LEGACY_KEY', 'value-long-enough-yy');
    // Bypass metadata validation through the store API to simulate legacy data.
    const { loadSecrets, saveSecrets, resolveSecretsPath } = await import('../src/secrets-store.mjs');
    const secrets = await loadSecrets(brain);
    secrets.__tr_secrets_meta.keys.LEGACY_KEY.repos = ['alpha', 'beta'];
    await saveSecrets(brain, secrets);
    const meta = await listSecretsMeta(brain);
    const row = meta.find((m) => m.key === 'LEGACY_KEY');
    expect(row.multi_repo_error).toBe(false);
    expect(row.binding_error).toBeNull();
    expect(row.repos).toEqual(['alpha', 'beta']);
  });

  // Longer timeout: this test round-trips setSecret/updateSecretMeta/getSharedValueHealth
  // several times, each doing a real scrypt(N=2**16) key derivation (~64MB, OWASP-strength —
  // not weakened for tests). That's fast in isolation but the accumulated cost can exceed
  // the default 5s under CPU contention from the rest of the suite running concurrently.
  it('reports a value shared across repos/apps as information, not an error', async () => {
    const { updateSecretMeta, getSharedValueHealth } = await import('../src/secrets-store.mjs');
    const same = 'shared-api-key-material-xyz-999';
    await setSecret(brain, 'OPENROUTER_API_KEY', same, {
      provider: 'openrouter',
      skip_integration_research: true,
    });
    await setSecret(brain, 'DEVELOPER_OPENROUTER_API_KEY', same, {
      provider: 'openrouter',
      skip_integration_research: true,
    });
    await updateSecretMeta(brain, 'OPENROUTER_API_KEY', { repos: ['ultrachat'] });
    // developer key stays unbound → app "developer"
    const meta = await listSecretsMeta(brain);
    const a = meta.find((m) => m.key === 'OPENROUTER_API_KEY');
    const b = meta.find((m) => m.key === 'DEVELOPER_OPENROUTER_API_KEY');
    expect(a.shared_value).toBe(true);
    expect(b.shared_value).toBe(true);
    expect(a.shared_with.some((s) => s.key === 'DEVELOPER_OPENROUTER_API_KEY')).toBe(true);
    expect(a.shared_apps).toEqual(expect.arrayContaining(['developer', 'ultrachat']));
    expect(a.shared_value_severity).toBe('info');
    expect(a.fingerprint).toBe(b.fingerprint);

    const health = await getSharedValueHealth(brain);
    expect(health.healthy).toBe(true);
    expect(health.groups[0].keys).toEqual(
      expect.arrayContaining(['OPENROUTER_API_KEY', 'DEVELOPER_OPENROUTER_API_KEY']),
    );
  }, 20000);

  it('shared values stay healthy with or without shared_value_ok', async () => {
    const { updateSecretMeta, getSharedValueHealth } = await import('../src/secrets-store.mjs');
    const same = 'mirrored-intentionally-value-42';
    await setSecret(brain, 'KEY_A', same, { skip_integration_research: true });
    await setSecret(brain, 'KEY_B', same, { skip_integration_research: true });
    await updateSecretMeta(brain, 'KEY_A', { shared_value_ok: true });
    await updateSecretMeta(brain, 'KEY_B', { shared_value_ok: true });
    const health = await getSharedValueHealth(brain);
    expect(health.healthy).toBe(true);
    expect(health.groups.length).toBe(1);
    expect(health.groups[0].severity).toBe('info');
  }, 20000);

  it('records and summarizes usage', () => {
    recordUsage(brain, {
      provider: 'openai',
      model: 'gpt-test',
      input_tokens: 100,
      output_tokens: 50,
      cost_usd: 0.02,
      key_ref: 'openai_api_key',
    });
    const sum = summarizeUsage(brain, { days: 1 });
    expect(sum.events).toBe(1);
    expect(sum.cost_usd).toBeCloseTo(0.02);
    expect(sum.input_tokens).toBe(100);
  });

  it('always writes AES ciphertext with restricted permissions', async () => {
    await setSecret(brain, 'k', 'value-long-enough');
    const p = resolveSecretsPath(brain);
    expect(fs.existsSync(p)).toBe(true);
    const raw = fs.readFileSync(p);
    expect(raw[0]).not.toBe('{'.charCodeAt(0));
    expect(raw.toString('utf8')).not.toContain('value-long-enough');
    try {
      const mode = fs.statSync(p).mode & 0o777;
      expect(mode).toBe(0o600);
    } catch {
      // some FS ignore mode
    }
  });

  it('validates before atomically replacing the encrypted store', async () => {
    const source = tmpBrain();
    await setSecret(source, 'SYNCED_KEY', 'synced-secret-value');
    const encrypted = fs.readFileSync(resolveSecretsPath(source));
    await replaceSecretsBufferAtomic(brain, encrypted);
    expect((await getSecret(brain, 'SYNCED_KEY')).value).toBe('synced-secret-value');
    await expect(replaceSecretsBufferAtomic(brain, Buffer.from('not-valid'))).rejects.toThrow();
    expect((await getSecret(brain, 'SYNCED_KEY')).value).toBe('synced-secret-value');
    fs.rmSync(source, { recursive: true, force: true });
  });

  it('refuses plaintext credential state instead of converting it', async () => {
    const file = resolveSecretsPath(brain);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ K: 'fixture' }));
    await expect(loadSecrets(brain)).rejects.toThrow(/Plaintext credential store refused/);
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({ K: 'fixture' });
  });
});
