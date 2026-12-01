import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runtimeConfiguration, connectionToken, saveConnectionToken, assertLegacyTokenNotRebound, RUNTIME_CREDENTIAL_KEYS } from '../src/configuration.mjs';
import { setSecret } from '../src/secrets-store.mjs';

const PASSWORD = 'test-only-password-for-aes-gcm';
const AUTH_TOKEN = 'tr_auth_token_canary_1';
const LEGACY_TOKEN = 'tr_legacy_token_canary_2';
const INVALID_ENDPOINTS = [
  'https://fixture-user:fixture-only@brain.test/',
  'https://@brain.test/',
  'https:brain.test',
  'https:///brain.test/',
  'https://brain.test:/',
  'https://br%61in.test/',
  'https://*.test/',
  'https://brain.test/\t',
  'https://brain.test\\/',
  'http://127.1/',
];

describe('canonical credential keys', () => {
  let brainDir;
  const prev = process.env.TR_SECRETS_PASSWORD;
  beforeEach(() => { brainDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-cfg-')); fs.mkdirSync(path.join(brainDir, 'config')); process.env.TR_SECRETS_PASSWORD = PASSWORD; });
  afterEach(() => { fs.rmSync(brainDir, { recursive: true, force: true }); if (prev === undefined) delete process.env.TR_SECRETS_PASSWORD; else process.env.TR_SECRETS_PASSWORD = prev; });

  it('exposes exactly the documented canonical keys', () => {
    expect(RUNTIME_CREDENTIAL_KEYS).toEqual({
      googleApiKey: 'GOOGLE_API_KEY', openAiApiKey: 'OPENAI_API_KEY', openRouterApiKey: 'OPENROUTER_API_KEY',
      braveApiKey: 'BRAVE_SEARCH_API_KEY', braveSearchApiKey: 'BRAVE_SEARCH_API_KEY', exaApiKey: 'EXA_API_KEY',
      githubToken: 'GITHUB_TOKEN', serperApiKey: 'SERPER_API_KEY', tavilyApiKey: 'TAVILY_API_KEY',
      totalRecallToken: 'TOTAL_RECALL_TOKEN', trPat: 'TR_PAT',
    });
  });

  it('consumes a canonical key and ignores a lowercase alias', async () => {
    await setSecret(brainDir, 'GOOGLE_API_KEY', 'canonical-value');
    await setSecret(brainDir, 'openai_api_key', 'lowercase-value');
    const config = runtimeConfiguration({ brainDir });
    expect(config.googleApiKey).toBe('canonical-value');
    expect(config.openAiApiKey).toBeUndefined();
  });
});

describe('connectionToken', () => {
  let root, brainDir, legacyDir, legacyFile;
  const prev = process.env.TR_SECRETS_PASSWORD;
  const writeLegacy = (cfg, file = legacyFile) => fs.writeFileSync(file, JSON.stringify(cfg), { mode: 0o600 });
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-conn-'));
    brainDir = path.join(root, 'auth-brain'); fs.mkdirSync(path.join(brainDir, 'config'), { recursive: true });
    legacyDir = path.join(root, 'legacy-brain'); fs.mkdirSync(path.join(legacyDir, 'config'), { recursive: true });
    legacyFile = path.join(legacyDir, 'config', 'brain.json');
    process.env.TR_SECRETS_PASSWORD = PASSWORD;
  });
  afterEach(() => { fs.rmSync(root, { recursive: true, force: true }); if (prev === undefined) delete process.env.TR_SECRETS_PASSWORD; else process.env.TR_SECRETS_PASSWORD = prev; });

  it('returns the Auth token for the configured origin and prefers it over a legacy token', async () => {
    await saveConnectionToken({ brainDir, url: 'https://brain.test/', token: AUTH_TOKEN });
    writeLegacy({ url: 'https://brain.test/', token: LEGACY_TOKEN });
    expect(connectionToken({ brainDir, url: 'https://brain.test:443/x', legacyBrainJson: [legacyFile] })).toEqual({ token: AUTH_TOKEN, source: 'auth', origin: 'https://brain.test' });
    expect(connectionToken({ brainDir, legacyBrainJson: [legacyFile] }).token).toBe(AUTH_TOKEN);
  });

  it('reads a legacy token in place for old installs, without any store, migration or write', () => {
    writeLegacy({ url: 'https://brain.test', token: LEGACY_TOKEN });
    const before = fs.readFileSync(legacyFile, 'utf8');
    const out = connectionToken({ brainDir, url: 'https://brain.test', legacyBrainJson: [legacyFile] });
    expect(out).toEqual({ token: LEGACY_TOKEN, source: 'legacy', origin: 'https://brain.test' });
    expect(fs.readFileSync(legacyFile, 'utf8')).toBe(before);
    expect(fs.readdirSync(path.join(brainDir, 'config'))).toEqual([]);
  });

  it('never forwards a saved token to a different origin, scheme or port', async () => {
    await saveConnectionToken({ brainDir, url: 'https://brain.test', token: AUTH_TOKEN });
    writeLegacy({ url: 'https://brain.test', token: LEGACY_TOKEN });
    for (const url of ['https://other.test', 'http://brain.test', 'https://brain.test:8443', 'not a url', 'ftp://brain.test']) {
      expect(connectionToken({ brainDir, url, legacyBrainJson: [legacyFile] })).toMatchObject({ token: null, source: null, reason: 'origin-mismatch' });
    }
  });

  it('refuses an invalid explicit endpoint before opening Auth or legacy files', () => {
    fs.writeFileSync(path.join(brainDir, 'config', 'secrets.enc'), 'synthetic unreadable fixture');
    for (const url of INVALID_ENDPOINTS) {
      const result = connectionToken({ brainDir, url, legacyBrainJson: ['invalid fixture path'] });
      expect(result).toEqual({ token: null, source: null, origin: null, reason: 'origin-mismatch' });
    }
  });

  it('refuses ambiguous bindings from the connection and generic metadata paths without a write', async () => {
    for (const url of INVALID_ENDPOINTS) {
      await expect(saveConnectionToken({ brainDir, url, token: AUTH_TOKEN })).rejects.toThrow(/^A connection token needs an explicit http\(s\)/);
      await expect(setSecret(brainDir, 'TOTAL_RECALL_TOKEN', AUTH_TOKEN, { bound_origin: url })).rejects.toThrow(/^bound_origin must be an explicit http\(s\)/);
    }
    expect(fs.readdirSync(path.join(brainDir, 'config'))).toEqual([]);
  });

  it('does not use a legacy entry whose endpoint contains userinfo', () => {
    writeLegacy({ url: INVALID_ENDPOINTS[0], token: LEGACY_TOKEN });
    expect(connectionToken({ brainDir, url: 'https://brain.test', legacyBrainJson: [legacyFile] }).token).toBeNull();
    expect(connectionToken({ brainDir, legacyBrainJson: [legacyFile] }).token).toBeNull();
    expect(() => assertLegacyTokenNotRebound({ file: legacyFile, url: INVALID_ENDPOINTS[0] })).toThrow(/^The backend URL must be an explicit http\(s\)/);
  });

  it('retains default port normalization and explicitly formed loopback IPv6 URLs', async () => {
    for (const [url, canonical] of [
      ['http://127.0.0.1:80/example', 'http://127.0.0.1'],
      ['http://[::1]:3000/example', 'http://[::1]:3000'],
    ]) {
      expect(await saveConnectionToken({ brainDir, url, token: AUTH_TOKEN })).toMatchObject({ origin: canonical });
      expect(connectionToken({ brainDir, url: canonical })).toMatchObject({ origin: canonical, source: 'auth' });
    }
  });

  it('returns no token when neither a url nor a configured endpoint names an origin', async () => {
    await saveConnectionToken({ brainDir, url: 'https://brain.test', token: AUTH_TOKEN });
    expect(connectionToken({ brainDir, legacyBrainJson: [] })).toMatchObject({ token: null, reason: 'no-configured-endpoint' });
    writeLegacy({ token: LEGACY_TOKEN });
    expect(connectionToken({ brainDir, legacyBrainJson: [legacyFile] })).toMatchObject({ token: null, reason: 'no-configured-endpoint' });
  });

  it('an Auth token follows its own binding, not the brain.json url', async () => {
    await saveConnectionToken({ brainDir, url: 'https://a.test', token: AUTH_TOKEN });
    writeLegacy({ url: 'https://b.test' });
    expect(connectionToken({ brainDir, url: 'https://b.test', legacyBrainJson: [legacyFile] })).toMatchObject({ token: null, reason: 'origin-mismatch' });
    expect(connectionToken({ brainDir, legacyBrainJson: [legacyFile] })).toMatchObject({ token: null, reason: 'origin-mismatch' });
    // Auth alone binds it, so no brain.json is needed for the endpoint it was saved for.
    expect(connectionToken({ brainDir, url: 'https://a.test', legacyBrainJson: [] })).toMatchObject({ token: AUTH_TOKEN, source: 'auth' });
  });

  it('never forwards an unbound Auth token, and replacing a value drops the old binding', async () => {
    await setSecret(brainDir, 'TOTAL_RECALL_TOKEN', AUTH_TOKEN);
    writeLegacy({ url: 'https://brain.test' });
    expect(connectionToken({ brainDir, url: 'https://brain.test', legacyBrainJson: [legacyFile] })).toMatchObject({ token: null, reason: 'token-unbound' });
    await saveConnectionToken({ brainDir, url: 'https://brain.test', token: AUTH_TOKEN });
    expect(connectionToken({ brainDir, url: 'https://brain.test', legacyBrainJson: [legacyFile] }).token).toBe(AUTH_TOKEN);
    await setSecret(brainDir, 'TOTAL_RECALL_TOKEN', 'tr_replaced_through_the_plain_setter');
    expect(connectionToken({ brainDir, url: 'https://brain.test', legacyBrainJson: [legacyFile] })).toMatchObject({ token: null, reason: 'token-unbound' });
    // The same value saved again keeps its binding.
    await saveConnectionToken({ brainDir, url: 'https://brain.test', token: 'tr_same' });
    await setSecret(brainDir, 'TOTAL_RECALL_TOKEN', 'tr_same');
    expect(connectionToken({ brainDir, url: 'https://brain.test', legacyBrainJson: [legacyFile] }).token).toBe('tr_same');
  });

  it('serves a legacy token only for its own file endpoint, even when an Auth token is bound elsewhere', async () => {
    await saveConnectionToken({ brainDir, url: 'https://a.test', token: AUTH_TOKEN });
    writeLegacy({ url: 'https://b.test', token: LEGACY_TOKEN });
    expect(connectionToken({ brainDir, url: 'https://b.test', legacyBrainJson: [legacyFile] })).toMatchObject({ token: LEGACY_TOKEN, source: 'legacy' });
    expect(connectionToken({ brainDir, url: 'https://a.test', legacyBrainJson: [legacyFile] })).toMatchObject({ token: AUTH_TOKEN, source: 'auth' });
  });

  it('saveConnectionToken validates its input and never returns the token', async () => {
    const out = await saveConnectionToken({ brainDir, url: 'https://brain.test/path', token: AUTH_TOKEN, actor: 'test' });
    expect(out).toEqual({ key: 'TOTAL_RECALL_TOKEN', origin: 'https://brain.test' });
    await expect(saveConnectionToken({ brainDir, url: 'ftp://x.test', token: 'x' })).rejects.toThrow(/http\(s\)/);
    await expect(saveConnectionToken({ brainDir, url: undefined, token: 'x' })).rejects.toThrow(/http\(s\)/);
    await expect(saveConnectionToken({ brainDir, url: 'https://brain.test', token: '  ' })).rejects.toThrow(/non-empty/);
    await expect(saveConnectionToken({ url: 'https://brain.test', token: 'x' })).rejects.toThrow(/Select an auth store/);
  });

  it('assertLegacyTokenNotRebound blocks only an origin change on a file that holds a legacy token', () => {
    writeLegacy({ url: 'https://old.test', token: LEGACY_TOKEN });
    expect(assertLegacyTokenNotRebound({ file: legacyFile, url: 'https://old.test/other' })).toEqual({ ok: true });
    expect(() => assertLegacyTokenNotRebound({ file: legacyFile, url: 'https://new.test' })).toThrow(/legacy token/);
    expect(() => assertLegacyTokenNotRebound({ file: legacyFile, url: 'not a url' })).toThrow(/http\(s\)/);
    writeLegacy({ url: 'https://old.test' });
    expect(assertLegacyTokenNotRebound({ file: legacyFile, url: 'https://new.test' })).toEqual({ ok: true });
    expect(JSON.parse(fs.readFileSync(legacyFile, 'utf8'))).toEqual({ url: 'https://old.test' });
  });

  it('uses the first brain.json that defines an endpoint', async () => {
    const second = path.join(root, 'second.json'.replace('second.json', 'g')); fs.mkdirSync(second); const globalFile = path.join(second, 'brain.json');
    writeLegacy({ name: 'project-without-url' });
    writeLegacy({ url: 'https://global.test', token: LEGACY_TOKEN }, globalFile);
    expect(connectionToken({ brainDir, url: 'https://global.test', legacyBrainJson: [legacyFile, globalFile] })).toMatchObject({ token: LEGACY_TOKEN, source: 'legacy' });
  });

  it('stops when the Auth store cannot be decrypted, and never falls back to the legacy token', async () => {
    await saveConnectionToken({ brainDir, url: 'https://brain.test', token: AUTH_TOKEN });
    writeLegacy({ url: 'https://brain.test', token: LEGACY_TOKEN });
    process.env.TR_SECRETS_PASSWORD = 'a-different-password-entirely';
    expect(() => connectionToken({ brainDir, url: 'https://brain.test', legacyBrainJson: [legacyFile] })).toThrow();
  });

  it('stops when the store exists but no password is available', async () => {
    await saveConnectionToken({ brainDir, url: 'https://brain.test', token: AUTH_TOKEN });
    writeLegacy({ url: 'https://brain.test', token: LEGACY_TOKEN });
    delete process.env.TR_SECRETS_PASSWORD;
    expect(() => connectionToken({ brainDir, url: 'https://brain.test', legacyBrainJson: [legacyFile] })).toThrow(/Unlock auth/);
  });

  it('stops on a plaintext store', () => {
    writeLegacy({ url: 'https://brain.test', token: LEGACY_TOKEN });
    fs.writeFileSync(path.join(brainDir, 'config', 'secrets.enc'), JSON.stringify({ TOTAL_RECALL_TOKEN: 'plain' }));
    expect(() => connectionToken({ brainDir, url: 'https://brain.test', legacyBrainJson: [legacyFile] })).toThrow();
  });

  it('ignores a symlinked or hard-linked brain.json', () => {
    const real = path.join(root, 'elsewhere.json'); fs.writeFileSync(real, JSON.stringify({ url: 'https://brain.test', token: LEGACY_TOKEN }));
    fs.symlinkSync(real, legacyFile);
    expect(connectionToken({ brainDir, url: 'https://brain.test', legacyBrainJson: [legacyFile] })).toMatchObject({ token: null, origin: null });
    fs.rmSync(legacyFile); fs.linkSync(real, legacyFile);
    expect(connectionToken({ brainDir, url: 'https://brain.test', legacyBrainJson: [legacyFile] })).toMatchObject({ token: null });
  });

  it('refuses a non-brain.json or relative legacy context and a missing store selection', () => {
    expect(() => connectionToken({ brainDir, legacyBrainJson: ['relative/brain.json'] })).toThrow(/absolute brain.json/);
    expect(() => connectionToken({ brainDir, legacyBrainJson: [path.join(root, 'secrets.enc')] })).toThrow(/absolute brain.json/);
    expect(() => connectionToken({ legacyBrainJson: [] })).toThrow(/Select an auth store/);
    expect(() => connectionToken({ brainDir, legacyBrainJson: 'x' })).toThrow(/list/);
  });
});
