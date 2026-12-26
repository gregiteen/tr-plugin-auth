import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../src/logger.mjs', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const { setSecret, listSecretsMeta } = await import('../src/secrets-store.mjs');

vi.mock('../src/throttled-fetch.mjs', () => ({
  throttledFetch: vi.fn(),
}));

import { throttledFetch } from '../src/throttled-fetch.mjs';
const {
  resolveProbeName,
  sanitizeProbeError,
  syncSecretAccount,
  getTrackingHealth,
  syncAllSecretAccounts,
} = await import('../src/provider-account-sync.mjs');

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  };
}

describe('provider-account-sync', () => {
  let brain;
  const prevPass = process.env.TR_SECRETS_PASSWORD;

  beforeEach(() => {
    brain = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-pas-'));
    fs.mkdirSync(path.join(brain, 'config'), { recursive: true });
    process.env.TR_SECRETS_PASSWORD = 'test-only-password-for-aes-gcm';
    vi.mocked(throttledFetch).mockReset();
  });

  afterEach(() => {
    fs.rmSync(brain, { recursive: true, force: true });
    if (prevPass === undefined) delete process.env.TR_SECRETS_PASSWORD;
    else process.env.TR_SECRETS_PASSWORD = prevPass;
  });

  it('resolveProbeName maps known keys and value prefixes', () => {
    expect(resolveProbeName('OPENROUTER_API_KEY', {}, 'sk-or-v1-x')).toBe('openrouter');
    expect(resolveProbeName('GITHUB_TOKEN', {}, 'ghp_xxx')).toBe('github');
    expect(resolveProbeName('ELEVENLABS_API_KEY', {}, 'el_x')).toBe('elevenlabs');
    expect(resolveProbeName('ANTHROPIC_API_KEY', {}, 'sk-ant-api03-x')).toBe('anthropic');
    expect(resolveProbeName('UNKNOWN_FOO', {}, 'random')).toBe(null);
  });

  it('OpenRouter probe marks tracking ok and persists meta', async () => {
    await setSecret(brain, 'OPENROUTER_API_KEY', 'sk-or-v1-test', {
      provider: 'openrouter',
      skip_integration_research: true,
    });
    vi.mocked(throttledFetch).mockResolvedValueOnce(
      jsonResponse(200, {
        data: {
          label: 'tr',
          usage: 1.5,
          usage_daily: 0.1,
          limit: 10,
          limit_remaining: 8.5,
        },
      }),
    );
    const r = await syncSecretAccount(brain, 'OPENROUTER_API_KEY');
    expect(r.tracking_status).toBe('ok');
    expect(r.usage.credits_used_all_time).toBe(1.5);
    const meta = await listSecretsMeta(brain);
    const row = meta.find((k) => k.key === 'OPENROUTER_API_KEY');
    expect(row.tracking_status).toBe('ok');
    expect(row.account_api).toBe(true);
    expect(row.usage_api).toBe(true);
  });

  it('OpenAI project key without admin costs is ERROR under strict mode', async () => {
    await setSecret(brain, 'OPENAI_API_KEY', 'sk-proj-test', {
      provider: 'openai',
      skip_integration_research: true,
    });
    vi.mocked(throttledFetch)
      .mockResolvedValueOnce(jsonResponse(200, { data: [{ id: 'gpt-4' }] }))
      .mockResolvedValueOnce(jsonResponse(403, { error: 'forbidden' }));
    const r = await syncSecretAccount(brain, 'OPENAI_API_KEY', { strict: true });
    expect(r.tracking_status).toBe('error');
    expect(r.key_valid).toBe(true);
    expect(r.error).toMatch(/Admin API key/i);
  });

  it('tracking_exempt yields exempt status', async () => {
    await setSecret(brain, 'BRAVE_SEARCH_API_KEY', 'brave-x', {
      provider: 'brave',
      skip_integration_research: true,
    });
    await syncSecretAccount(brain, 'BRAVE_SEARCH_API_KEY', { force_exempt: true });
    const health = await getTrackingHealth(brain);
    expect(health.healthy).toBe(true);
    expect(health.exempt).toBe(1);
  });

  it('never-synced keys are tracking errors', async () => {
    await setSecret(brain, 'SOME_RANDOM_KEY', 'value-x', { skip_integration_research: true });
    const health = await getTrackingHealth(brain);
    expect(health.healthy).toBe(false);
    expect(health.errors).toBeGreaterThanOrEqual(1);
  });

  it('self-hosted mailcow is auto-ok at $0', async () => {
    await setSecret(brain, 'MAILCOW_API_KEY', 'mc-x', {
      provider: 'mailcow',
      skip_integration_research: true,
    });
    const r = await syncSecretAccount(brain, 'MAILCOW_API_KEY');
    expect(r.tracking_status).toBe('ok');
    expect(r.subscription?.monthly_cost_usd).toBe(0);
  });

  it('syncAllSecretAccounts reports unhealthy when errors remain', async () => {
    await setSecret(brain, 'OPENAI_API_KEY', 'sk-proj-x', {
      provider: 'openai',
      skip_integration_research: true,
    });
    vi.mocked(throttledFetch)
      .mockResolvedValue(jsonResponse(200, { data: [] }));
    // models ok, costs fail
    vi.mocked(throttledFetch).mockImplementation(async (url) => {
      if (String(url).includes('organization/costs')) {
        return jsonResponse(403, {});
      }
      return jsonResponse(200, { data: [] });
    });
    const report = await syncAllSecretAccounts(brain, { strict: true });
    expect(report.healthy).toBe(false);
    expect(report.errors).toBeGreaterThanOrEqual(1);
  });

  it('syncAllSecretAccounts isolates concurrent probe statuses and enforces keyTimeoutMs', async () => {
    await setSecret(brain, 'OPENROUTER_API_KEY', 'sk-or-v1-a', {
      provider: 'openrouter',
      skip_integration_research: true,
    });
    await setSecret(brain, 'ELEVENLABS_API_KEY', 'el-b', {
      provider: 'elevenlabs',
      skip_integration_research: true,
    });
    vi.mocked(throttledFetch).mockImplementation(async (url) => {
      if (String(url).includes('openrouter')) {
        await new Promise((r) => setTimeout(r, 15));
        return jsonResponse(401, { error: 'unauthorized' });
      }
      await new Promise((r) => setTimeout(r, 3000));
      return jsonResponse(200, { tier: 'starter' });
    });
    const report = await syncAllSecretAccounts(brain, {
      strict: true,
      concurrency: 2,
      keyTimeoutMs: 1800,
      timeoutMs: 4000,
    });
    expect(report.timed_out).toBe(true);
    expect(report.timed_out_keys.some((t) => t.key === 'ELEVENLABS_API_KEY')).toBe(true);
    const orRes = report.results.find((r) => r.key === 'OPENROUTER_API_KEY');
    expect(orRes).toMatchObject({ rejected: true, http_statuses: [401] });
  });

  it('codex_auth_json is treated as non-billable internal credential without HTTP probing', async () => {
    const authJson = JSON.stringify({
      auth_mode: 'chatgpt',
      tokens: {
        access_token: 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1c2VyLTEyMzQ1Njc4OTAifQ.signature12345',
        refresh_token: 'rt.1.secretRefreshTokenValue999',
      },
    }, null, 2);
    await setSecret(brain, 'codex_auth_json', authJson, {
      provider: 'openai',
      skip_integration_research: true,
    });
    const r = await syncSecretAccount(brain, 'codex_auth_json');
    expect(r.tracking_status).toBe('ok');
    expect(r.probe).toBe('internal-password');
    expect(throttledFetch).not.toHaveBeenCalled();
  });

  it('refuses multiline secrets in HTTP header probes and scrubs error text', async () => {
    const secret = 'sk-proj-line1\nrefresh=rt.1.leakedRefresh123\neyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJhYmNkZWZnaGkifQ.sig987654';
    await setSecret(brain, 'OPENAI_API_KEY', secret, {
      provider: 'openai',
      skip_integration_research: true,
    });
    const r = await syncSecretAccount(brain, 'OPENAI_API_KEY');
    expect(r.tracking_status).toBe('error');
    expect(r.error).toBe('Credential is not a single-line API key');
    expect(r.probe).toBe('skipped-multiline');
    expect(throttledFetch).not.toHaveBeenCalled();

    const scrubbed = sanitizeProbeError(
      `Invalid header: "Bearer ${secret}" rt.1.otherToken eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ4eXl5enp6eiJ9.sig111111`,
      secret,
    );
    expect(scrubbed).not.toContain('sk-proj-line1');
    expect(scrubbed).not.toContain('rt.1.leakedRefresh123');
    expect(scrubbed).not.toContain('rt.1.otherToken');
    expect(scrubbed).not.toContain('eyJhbGciOiJSUzI1NiJ9');
    expect(scrubbed).toContain('[REDACTED]');
  });
});
