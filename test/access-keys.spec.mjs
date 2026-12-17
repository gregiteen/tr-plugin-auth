import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authState } from '../src/metadata-state.mjs';

let oldAgentDir;
let agentDir;

async function loadKeysModule() {
  vi.resetModules();
  const { createKeyStore } = await import('../src/access-keys.mjs');
  return createKeyStore({ brainDir: path.join(agentDir, 'skills', 'total-recall') });
}

beforeEach(() => {
  oldAgentDir = process.env.AGENT_DIR;
  agentDir = fs.mkdtempSync(path.join(os.tmpdir(), 'total-recall-keys-'));
  process.env.AGENT_DIR = agentDir;
});

afterEach(() => {
  if (oldAgentDir === undefined) delete process.env.AGENT_DIR;
  else process.env.AGENT_DIR = oldAgentDir;
  fs.rmSync(agentDir, { recursive: true, force: true });
});

describe('PAT key store', () => {
  it('stores only token hashes and validates issued PATs', async () => {
    const { issueKey, isValidToken, loadKeys, recordKeyUsage } = await loadKeysModule();

    const issued = issueKey('codex', { scopes: ['*'] });
    expect(issued.token).toMatch(/^tr_/);
    expect(isValidToken(issued.token)).toBe(true);
    expect(isValidToken('local')).toBe(false);

    const raw = fs.readFileSync(authState(path.join(agentDir, 'skills', 'total-recall', 'config', 'keys.jsonl')).documentPath, 'utf8');
    expect(raw).not.toContain(issued.token);
    expect(raw).toContain('token_hash');

    expect(recordKeyUsage(issued.token)).toBe(true);
    const [stored] = loadKeys();
    expect(stored.hit_count).toBe(1);
    expect(stored.last_used_at).toBeTruthy();
    expect(stored.scopes).toEqual(['*']);
    expect(stored.expires_at).toBeNull();
  });

  it('retries a rejected usage compare-and-swap without losing another update', async () => {
    const store = await loadKeysModule();
    const { PluginStateStore } = await import('../src/ssss-store.mjs');
    const { authState } = await import('../src/metadata-state.mjs');
    const issued = store.issueKey('concurrent', { scopes: ['jobs:read'] });
    const write = PluginStateStore.prototype.write;
    let injected = false;
    const spy = vi.spyOn(PluginStateStore.prototype, 'write').mockImplementation(function (rows) {
      if (!injected && Array.isArray(rows) && rows.some(row => row.id === issued.id)) {
        injected = true;
        const other = authState(path.join(agentDir, 'skills', 'total-recall', 'config', 'keys.jsonl'));
        const current = other.read([]);
        current[0].hit_count = 3;
        write.call(other, current);
      }
      return write.call(this, rows);
    });
    try {
      expect(store.recordKeyUsage(issued.token)).toBe(true);
      expect(injected).toBe(true);
      expect(store.loadKeys()[0].hit_count).toBe(4);
      expect(store.listKeyUsage(issued.id)).toHaveLength(1);
    } finally { spy.mockRestore(); }
  });

  it('stores scoped keys and evaluates exact and wildcard scopes', async () => {
    const { issueKey, findValidKeyByToken, keyHasScope, keyHasAnyScope } = await loadKeysModule();

    const issued = issueKey('readonly', { scopes: ['memory:read', 'ssss:*'] });
    const stored = findValidKeyByToken(issued.token);

    expect(stored.scopes).toEqual(['memory:read', 'ssss:*']);
    expect(keyHasScope(stored, 'memory:read')).toBe(true);
    expect(keyHasScope(stored, 'memory:write')).toBe(false);
    expect(keyHasScope(stored, 'ssss:read')).toBe(true);
    expect(keyHasAnyScope(stored, ['memory:write', 'ssss:read'])).toBe(true);
  });

  it('rejects expired keys', async () => {
    const { issueKey, isValidToken, findValidKeyByToken } = await loadKeysModule();

    const issued = issueKey('expired', {
      scopes: ['memory:read'],
      expires_at: '2000-01-01T00:00:00.000Z',
    });

    expect(isValidToken(issued.token)).toBe(false);
    expect(findValidKeyByToken(issued.token)).toBeNull();
  });


  it('denies missing/empty scopes and rejects malformed lists', async () => {
    const store = await loadKeysModule();
    expect(store.keyHasScope(store.issueKey('empty'), 'memory:read')).toBe(false);
    expect(store.keyHasScope(store.issueKey('empty-list', { scopes: [] }), 'memory:read')).toBe(false);
    expect(() => store.issueKey('invalid', { scopes: ['bad syntax'] })).toThrow(/Invalid scopes/);
    expect(store.keyHasScope(null, 'memory:read')).toBe(false);
  });
  it('enforces role ceilings immediately after policy edits', async () => {
    const store = await loadKeysModule();
    const key = store.issueKey('reader', { scopes: ['*'], role: 'reader' });
    expect(store.keyHasScope(key, 'memory:read')).toBe(true);
    expect(store.keyHasScope(key, 'memory:write')).toBe(false);
    store.setRole('reader', []);
    expect(store.keyHasScope(key, 'memory:read')).toBe(false);
    expect(() => store.issueKey('unknown', { role: 'made-up' })).toThrow(/Unknown/);
  });
  it('prevents issuer privilege and expiry escalation and records token-free usage', async () => {
    const store = await loadKeysModule();
    const issuer = store.issueKey('issuer', { scopes: ['keys:write', 'memory:read'], expires_at: '2099-01-01T00:00:00.000Z' });
    expect(() => store.issueKey('escalation', { issuer, scopes: ['*'], expires_at: '2098-01-01' })).toThrow(/beyond/);
    expect(() => store.issueKey('forever', { issuer, scopes: ['memory:read'] })).toThrow(/outlive/);
    const child = store.issueKey('child', { issuer, scopes: ['memory:read'], expires_at: '2098-01-01' });
    expect(child.issued_by).toBe(issuer.id);
    store.recordKeyUsage(child.token, { method: 'GET', path: '/memory?secret=hidden', status: 200 });
    const events = store.listKeyUsage(child.id);
    expect(events[0]).toMatchObject({ key_id: child.id, method: 'GET', path: '/memory', status: 200 });
    expect(JSON.stringify(events)).not.toContain(child.token); expect(JSON.stringify(events)).not.toContain('hidden');
    store.revokeKey(child.id); expect(store.isValidToken(child.token)).toBe(false);
  });
});
