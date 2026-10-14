import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { getSecretsChecksum, syncLoop } from '../src/secrets-sync.mjs';
import * as leaderElection from '../src/leader-election.mjs';
import * as secretsStore from '../src/secrets-store.mjs';
import * as throttled from '../src/throttled-fetch.mjs';

vi.mock('node:fs', () => ({ default: { existsSync: vi.fn(), readFileSync: vi.fn(), mkdirSync: vi.fn() } }));
vi.mock('../src/leader-election.mjs', () => ({ isLeader: vi.fn(), getLeaderInfo: vi.fn() }));
vi.mock('../src/config.mjs', () => ({ brainDir: '/mock/brain' }));
vi.mock('../src/mesh-auth.mjs', () => ({ getMeshSyncAuthorization: vi.fn(async () => 'Bearer mesh-token') }));
vi.mock('../src/secrets-store.mjs', () => ({
  resolveSecretsPath: vi.fn(() => '/mock/brain/config/secrets.enc'),
  replaceSecretsBufferAtomic: vi.fn(),
}));
vi.mock('../src/throttled-fetch.mjs', () => ({ throttledFetch: vi.fn() }));
vi.mock('../src/logger.mjs', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() } }));

describe('secrets-sync', () => {
  beforeEach(() => vi.clearAllMocks());

  it('checksums the canonical encrypted secrets store', () => {
    vi.mocked(fs.existsSync).mockReturnValue(true);
    vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from('hello'));
    expect(getSecretsChecksum()).toBe(crypto.createHash('sha256').update('hello').digest('hex'));
    expect(secretsStore.resolveSecretsPath).toHaveBeenCalledWith('/mock/brain');
  });

  it('does nothing when this node is leader', async () => {
    vi.mocked(leaderElection.isLeader).mockResolvedValue(true);
    await syncLoop();
    expect(throttled.throttledFetch).not.toHaveBeenCalled();
  });
});
