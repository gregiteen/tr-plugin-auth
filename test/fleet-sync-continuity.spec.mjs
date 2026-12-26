import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-fleet-sync-'));
vi.mock('../src/leader-election.mjs', () => ({ getLeaderInfo: async () => ({ ip: '100.64.0.1', port: 3900 }), isLeader: async () => true }));
vi.mock('../src/mesh-auth.mjs', () => ({ getMeshSyncAuthorization: async () => 'Bearer x' }));
vi.mock('../src/config.mjs', () => ({ brainDir: dir }));
vi.mock('../src/throttled-fetch.mjs', () => ({ throttledFetch: async () => ({ ok: false, status: 500 }) }));
vi.mock('../src/logger.mjs', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() } }));

const { codexLoginStatusAllNodes, fleetSyncAuth } = await import('../src/secrets-sync.mjs');

describe('codexLoginStatusAllNodes and fleetSyncAuth', () => {
  it('runs codexLoginStatus locally for self and over exec for peers', async () => {
    const remoteCalls = [];
    const rows = await codexLoginStatusAllNodes({
      localIp: '100.64.0.2',
      localStatus: async () => ({ ok: true, leader: false, homes: [{ home: '/local/.codex', state: 'same' }] }),
      listNodes: async () => [
        { name: 'macmini', ip: '100.64.0.2' },
        { name: 'cloud', ip: '100.64.0.1' },
      ],
      exec: async (ip, cmd) => {
        remoteCalls.push({ ip, cmd });
        return { success: true, stdout: JSON.stringify({ ok: true, leader: true, homes: [] }), stderr: '' };
      },
    });
    expect(remoteCalls).toHaveLength(1);
    expect(remoteCalls[0].ip).toBe('100.64.0.1');
    expect(rows).toHaveLength(2);
    expect(rows[0].ok).toBe(true);
    expect(rows[1].leader).toBe(true);
  });

  it('refuses non-leader and pushes grants + codex sync to online peers on leader', async () => {
    const nonLeader = await fleetSyncAuth({ leader: false });
    expect(nonLeader.ok).toBe(false);

    const calls = [];
    const res = await fleetSyncAuth({
      leader: true,
      localIp: '100.64.0.1',
      leaderSyncFn: async () => ({ ok: true, refresh: { state: 'not-due' }, homes: [] }),
      listNodes: async () => [
        { name: 'cloud', ip: '100.64.0.1', online: true },
        { name: 'macmini', ip: '100.64.0.2', online: true },
        { name: 'laptop', ip: '100.64.0.6', online: false },
      ],
      exec: async (ip, cmd) => {
        calls.push({ ip, cmd });
        if (cmd.includes('sync-grants')) return { success: true, stdout: JSON.stringify({ ok: true, granted: 10, updated: 1, removed: 0 }), stderr: '' };
        return { success: true, stdout: JSON.stringify({ ok: true, homes: [{ home: '/Users/g/.codex', status: 'written', reason: 'store-newer' }] }), stderr: '' };
      },
    });
    expect(res.ok).toBe(true);
    expect(calls).toHaveLength(2);
    expect(calls[0].ip).toBe('100.64.0.2');
    expect(res.peers).toHaveLength(2);
    expect(res.peers[1].skipped).toBe('offline');
  });
});
