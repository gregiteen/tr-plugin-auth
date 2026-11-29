import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { run } from '../cli.mjs';
import { runCredentialMaintenance } from '../src/credential-maintenance.mjs';
import { isLeader } from '../src/leader-election.mjs';
import { getSecret, listSecretsMeta, readSecretAudit, resolveSecretsPath, secretValueFingerprint, setSecret, updateSecretMeta } from '../src/secrets-store.mjs';
import { throttledFetch } from '../src/throttled-fetch.mjs';

vi.mock('../src/leader-election.mjs', () => ({ isLeader: vi.fn() }));
vi.mock('../src/throttled-fetch.mjs', () => ({ throttledFetch: vi.fn() }));

const manifest = JSON.parse(fs.readFileSync(new URL('../plugin.json', import.meta.url), 'utf8'));
const previous = 'sk-or-v1-fixture-previous-credential';
const replacement = 'sk-or-v1-fixture-replacement-credential';
const management = 'sk-or-v1-fixture-management-credential';
const github = 'ghp_fixture_github_credential';
const openRouterKeyResponse = () => new Response(JSON.stringify({ data: { label: previous } }));
const http = (status, body) => new Response(JSON.stringify(body), { status });
const policies = {
  workspace_id: 'fixture-workspace', creator_user_id: 'fixture-member',
  limit: 12, limit_reset: 'monthly', include_byok_in_limit: true, expires_at: null,
};

describe('Auth scheduled credential maintenance', () => {
  let brain;
  let providerFetch;

  beforeEach(() => {
    brain = process.env.TR_SECRETS_BRAIN;
    vi.stubEnv('TR_SECRETS_PASSWORD', 'disposable-maintenance-test-password');
    vi.stubEnv('TR_SECRETS_NO_HOST_CARRIER', '1');
    vi.mocked(isLeader).mockReset().mockResolvedValue(true);
    vi.mocked(throttledFetch).mockReset().mockRejectedValue(new Error('Unexpected provider probe'));
    providerFetch = vi.fn().mockRejectedValue(new Error('Unexpected rotation fetch'));
    vi.stubGlobal('fetch', providerFetch);
  });

  afterEach(() => {
    fs.rmSync(path.join(brain, 'config'), { force: true, recursive: true });
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const store = (key, value, opts = {}) => setSecret(process.env.TR_SECRETS_BRAIN, key, value, {
    skip_integration_research: true, ...opts,
  });

  async function dueKey() {
    await store('OPENROUTER_API_KEY', previous, { provider: 'openrouter' });
    await updateSecretMeta(brain, 'OPENROUTER_API_KEY', {
      rotate_every_days: 1, auto_rotate: true, rotated_at: '2020-01-01T00:00:00Z',
    });
    vi.mocked(throttledFetch).mockImplementation(async () => openRouterKeyResponse());
  }

  it('dispatches the per-node manifest command through the Auth CLI and skips a missing store', async () => {
    const task = manifest.tasks.find((entry) => entry.command === 'secret maintain');
    expect(task).toMatchObject({ placement: 'per-node', schedule: '25 4 * * *' });
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    await run([manifest.cli.command, ...task.command.split(' ')]);
    expect(JSON.parse(log.mock.calls[0][0])).toEqual({ ok: true, status: 'no-store', checks: [], rotation: [] });
    expect(throttledFetch).not.toHaveBeenCalled();
    expect(fs.existsSync(resolveSecretsPath(brain))).toBe(false);
  });

  it('fails visibly on an unreadable store without probing', async () => {
    await store('GITHUB_TOKEN', github);
    vi.stubEnv('TR_SECRETS_PASSWORD', 'fixture-wrong-password');
    expect(await runCredentialMaintenance(brain)).toEqual({ ok: false, status: 'store-unavailable' });
    expect(throttledFetch).not.toHaveBeenCalled();
  });

  it.each([401, 403, 429, 503])('treats generic HTTP %s as inconclusive', async (status) => {
    await store('GITHUB_TOKEN', github);
    vi.mocked(throttledFetch).mockImplementation(async () => http(status, { message: `provider echoed ${github}` }));
    const report = await runCredentialMaintenance(brain);
    expect(report.checks).toEqual([expect.objectContaining({ key: 'GITHUB_TOKEN', liveness: 'inconclusive' })]);
    expect(throttledFetch).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(report)).not.toContain(github);
    expect((await getSecret(brain, 'GITHUB_TOKEN')).value).toBe(github);
  });

  it('requires two explicit rejections and reports aliases and both inventory blockers', async () => {
    await store('GITHUB_TOKEN', github);
    await updateSecretMeta(brain, 'GITHUB_TOKEN', { tracking_exempt: true });
    await store('GITHUB_ALIAS', github);
    const ciphertext = fs.readFileSync(resolveSecretsPath(brain));
    vi.mocked(throttledFetch).mockImplementation(async () => http(401, { message: 'Bad credentials' }));
    const report = await runCredentialMaintenance(brain);
    expect(report).toMatchObject({ ok: false, status: 'attention-required' });
    expect(report.checks).toContainEqual({
      key: 'GITHUB_TOKEN', liveness: 'rejected', provider: 'github',
      removal: { status: 'blocked', reasons: [
        'local-alias-exists', 'fleet-store-alias-inventory-incomplete', 'deployment-inventory-incomplete',
      ] },
    });
    expect(throttledFetch).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(report)).not.toContain(secretValueFingerprint(github));
    expect(fs.readFileSync(resolveSecretsPath(brain))).toEqual(ciphertext);
    expect(readSecretAudit(brain)).toContainEqual(expect.objectContaining({ action: 'provider-rejection-confirmed', key: 'GITHUB_TOKEN' }));
  });

  it('recognizes the documented DigitalOcean response and requires the explicit error body', async () => {
    await store('DIGITALOCEAN_API_TOKEN', 'dop_v1_disposable_fixture');
    await store('DO_API_TOKEN', 'dop_v1_other_disposable_fixture');
    vi.mocked(throttledFetch)
      .mockResolvedValueOnce(http(401, { id: 'unauthorized', message: 'Unable to authenticate you.' }))
      .mockResolvedValueOnce(http(401, { id: 'unauthorized', message: 'Unable to authenticate you.' }))
      .mockResolvedValueOnce(http(401, { id: 'unauthorized', message: 'Permission denied.' }));
    const report = await runCredentialMaintenance(brain);
    expect(report.checks.map((row) => row.liveness)).toEqual(['rejected', 'inconclusive']);
    expect(report.checks[0].removal.reasons).toEqual([
      'fleet-store-alias-inventory-incomplete', 'deployment-inventory-incomplete',
    ]);
    expect(throttledFetch).toHaveBeenCalledTimes(3);
  });

  it('uses a header for the Gemini check and preserves valid liveness despite missing billing data', async () => {
    const key = 'fixture-gemini-api-key';
    await store('GEMINI_API_KEY', key);
    vi.mocked(throttledFetch).mockResolvedValueOnce(http(200, { models: [] }));
    const report = await runCredentialMaintenance(brain);
    expect(report.checks[0]).toMatchObject({ liveness: 'valid' });
    expect(throttledFetch).toHaveBeenCalledWith('https://generativelanguage.googleapis.com/v1beta/models', {
      redirect: 'error', signal: expect.any(AbortSignal), headers: { Accept: 'application/json', 'x-goog-api-key': key },
    }, 12000);
    expect(JSON.stringify(report)).not.toContain(key);
  });

  it('keeps an interrupted confirmation inconclusive', async () => {
    await store('GITHUB_TOKEN', github);
    vi.mocked(throttledFetch)
      .mockResolvedValueOnce(http(401, { message: 'Bad credentials' }))
      .mockRejectedValueOnce(new Error(github));
    const report = await runCredentialMaintenance(brain);
    expect(report.checks[0]).toMatchObject({ liveness: 'inconclusive' });
    expect(report.checks[0].removal).toBeUndefined();
    expect(JSON.stringify(report)).not.toContain(github);
  });

  it('keeps an OpenRouter outage response inconclusive and verifies the bound origin', async () => {
    await store('OPENROUTER_API_KEY', previous);
    await store('GITHUB_TOKEN', github);
    await updateSecretMeta(brain, 'GITHUB_TOKEN', { bound_origin: 'https://wrong.example' });
    vi.mocked(throttledFetch).mockResolvedValueOnce(http(401, { error: { code: 401, message: 'User not found' } }));
    const report = await runCredentialMaintenance(brain);
    expect(report.checks).toEqual([
      expect.objectContaining({ liveness: 'inconclusive', reason: 'provider-check-inconclusive' }),
      expect.objectContaining({ liveness: 'inconclusive', reason: 'no-safe-probe' }),
    ]);
    expect(throttledFetch).toHaveBeenCalledOnce();
  });

  it('finds rotation due on followers while reserving writes for the leader', async () => {
    await dueKey();
    vi.mocked(isLeader).mockResolvedValue(false);
    const report = await runCredentialMaintenance(brain);
    expect(report.rotation).toEqual([{ key: 'OPENROUTER_API_KEY', status: 'deferred', reason: 'follower' }]);
    expect(providerFetch).not.toHaveBeenCalled();
  });

  function mockRotation({ guardrails = [], mintStatus = 201, verify = true, beforeVerify } = {}) {
    const hash = secretValueFingerprint(previous);
    providerFetch.mockImplementation(async (url, init) => {
      if (url.endsWith(`/keys/${hash}`)) return http(200, { data: { ...policies, hash, disabled: false } });
      if (url.includes('/guardrails/assignments/keys')) return http(200, { data: guardrails, total_count: guardrails.length });
      if (init.method === 'POST') {
        expect(JSON.parse(init.body)).toMatchObject(policies);
        if (mintStatus !== 201) return http(mintStatus, { error: { message: management } });
        return http(201, { key: replacement, data: { ...policies, hash: secretValueFingerprint(replacement), disabled: false } });
      }
      if (url.endsWith('/key')) {
        expect(init.headers.Authorization).toBe(`Bearer ${replacement}`);
        await beforeVerify?.();
        return verify
          ? http(200, { data: { is_management_key: false, creator_user_id: policies.creator_user_id } })
          : http(403, { message: replacement });
      }
      throw new Error('Unexpected provider operation');
    });
  }

  it('stores a verified replacement with its provider id and retains old/deployed credentials', async () => {
    await dueKey();
    await store('OPENROUTER_MANAGEMENT_KEY', management);
    const project = path.join(brain, 'fixture-project');
    fs.mkdirSync(project);
    const projection = path.join(project, '.env');
    fs.writeFileSync(projection, `OPENROUTER_API_KEY=${previous}\n`);
    await updateSecretMeta(brain, 'OPENROUTER_API_KEY', { project_path: project });
    mockRotation();
    const report = await runCredentialMaintenance(brain);
    expect(report.rotation).toEqual([{ key: 'OPENROUTER_API_KEY', status: 'rotated-overlap', reason: 'previous-key-retained' }]);
    expect(providerFetch.mock.calls.map(([, options]) => options.method || 'GET')).toEqual(['GET', 'GET', 'POST', 'GET']);
    expect((await getSecret(brain, 'OPENROUTER_API_KEY')).value).toBe(replacement);
    expect((await listSecretsMeta(brain)).find((row) => row.key === 'OPENROUTER_API_KEY')).toMatchObject({
      provider_key_id: secretValueFingerprint(replacement), rotation_overdue: false,
    });
    expect(fs.readFileSync(projection, 'utf8')).toContain(previous);
    expect(JSON.stringify(report)).not.toMatch(/sk-or-v1-fixture/);
    expect((await runCredentialMaintenance(brain)).rotation).toEqual([]);
    await updateSecretMeta(brain, 'OPENROUTER_API_KEY', { rotated_at: '2020-01-01T00:00:00Z' });
    expect((await runCredentialMaintenance(brain)).rotation).toEqual([
      { key: 'OPENROUTER_API_KEY', status: 'deferred', reason: 'previous-overlap-awaits-inventory' },
    ]);
  });

  it('permits a later attempt after a documented provider refusal to mint', async () => {
    await dueKey();
    await store('OPENROUTER_MANAGEMENT_KEY', management);
    mockRotation({ mintStatus: 403 });
    const report = await runCredentialMaintenance(brain);
    expect(report.rotation).toEqual([
      { key: 'OPENROUTER_API_KEY', status: 'failed', reason: 'provider-mint-refused' },
    ]);
    expect(JSON.stringify(report)).not.toContain(management);
    expect((await getSecret(brain, 'OPENROUTER_API_KEY')).value).toBe(previous);
    mockRotation();
    expect((await runCredentialMaintenance(brain)).rotation[0].status).toBe('rotated-overlap');
  });

  it('preserves the original when the replacement is denied', async () => {
    await dueKey();
    await store('OPENROUTER_MANAGEMENT_KEY', management);
    mockRotation({ verify: false });
    expect((await runCredentialMaintenance(brain)).rotation).toEqual([
      { key: 'OPENROUTER_API_KEY', status: 'failed', reason: 'replacement-verification-failed' },
    ]);
    expect((await getSecret(brain, 'OPENROUTER_API_KEY')).value).toBe(previous);
    providerFetch.mockClear();
    expect((await runCredentialMaintenance(brain)).rotation).toEqual([
      { key: 'OPENROUTER_API_KEY', status: 'failed', reason: 'replacement-attempt-pending' },
    ]);
    expect(providerFetch).not.toHaveBeenCalled();
  });

  it('preserves a concurrent update rather than storing a now-stale replacement', async () => {
    await dueKey();
    await store('OPENROUTER_MANAGEMENT_KEY', management);
    mockRotation({ beforeVerify: () => store('OPENROUTER_API_KEY', 'fixture-concurrent-write') });
    expect((await runCredentialMaintenance(brain)).rotation).toEqual([
      { key: 'OPENROUTER_API_KEY', status: 'failed', reason: 'replacement-not-committed' },
    ]);
    expect((await getSecret(brain, 'OPENROUTER_API_KEY')).value).toBe('fixture-concurrent-write');
  });

  it('does not mint a replacement when a key-specific guardrail would be lost', async () => {
    await dueKey();
    await store('OPENROUTER_MANAGEMENT_KEY', management);
    mockRotation({ guardrails: [{ key_hash: secretValueFingerprint(previous) }] });
    expect((await runCredentialMaintenance(brain)).rotation).toEqual([
      { key: 'OPENROUTER_API_KEY', status: 'deferred', reason: 'provider-overlap-policy-unverified' },
    ]);
    expect(providerFetch.mock.calls.every(([, options]) => !options.method)).toBe(true);
  });
});
