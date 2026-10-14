import { describe, it, expect, afterEach } from 'vitest';
import path from 'node:path';
import { sanitizeRuntimeEnvironment } from '../src/runtime-credentials.mjs';
import { defaultBrainDir } from '../src/secrets-store.mjs';
const names = ['TR_SECRETS_BRAIN', '_TR_TEST_BRAIN_DIR', 'TR_BRAIN', 'AGENT_DIR', '_TR_TEST_AGENT_DIR'];
const saved = Object.fromEntries(names.map(name => [name, process.env[name]]));
afterEach(() => { for (const [name, value] of Object.entries(saved)) if (value === undefined) delete process.env[name]; else process.env[name] = value; });
describe('auth runtime boundaries', () => {
  it('removes master, provider, password and session credentials from inherited process environments', () => {
    expect(sanitizeRuntimeEnvironment({ PATH: '/bin', SSH_AUTH_SOCK: '/fixture/socket', TR_SECRETS_BRAIN: '/fixture/brain', TR_SECRETS_PASSWORD: 'private', SESSION_SECRET: 'private', OPENAI_API_KEY: 'private', CLAUDE_CODE_OAUTH_TOKEN: 'private' })).toEqual({ PATH: '/bin', SSH_AUTH_SOCK: '/fixture/socket', TR_SECRETS_BRAIN: '/fixture/brain' });
  });
  it('honors an explicit missing agent root without switching to the home brain', () => {
    for (const name of names) delete process.env[name];
    process.env.AGENT_DIR = path.resolve('/fixture/nonexistent-agent');
    expect(defaultBrainDir()).toBe(path.join(process.env.AGENT_DIR, 'skills/total-recall'));
    process.env.TR_SECRETS_BRAIN = path.resolve('/fixture/selected-brain');
    expect(defaultBrainDir()).toBe(process.env.TR_SECRETS_BRAIN);
  });
});
