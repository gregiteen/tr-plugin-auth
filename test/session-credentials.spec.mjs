import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createSessionCredentials } from '../src/session-credentials.mjs';
import { loadSecrets, loadSecretsSync, saveSecretsSync, validateSecretsBuffer } from '../src/secrets-gateway.mjs';
import { migrateLegacyCredentials } from '../src/credential-migration.mjs';
import { preserveCredentials } from '../src/credential-preservation.mjs';
describe('auth-owned sessions and passwords', () => {
  it('rejects plaintext stores and synchronization imports instead of falling back', async () => {
    const brain = path.join(process.env.AGENT_DIR, 'plaintext-refusal');
    fs.mkdirSync(path.join(brain, 'config'), { recursive: true });
    const bytes = Buffer.from(JSON.stringify({ LEGACY: 'fixture-only' }));
    fs.writeFileSync(path.join(brain, 'config/secrets.enc'), bytes);
    expect(() => loadSecretsSync(brain)).toThrow();
    await expect(loadSecrets(brain)).rejects.toThrow();
    await expect(validateSecretsBuffer(bytes)).rejects.toThrow();
    expect(fs.readFileSync(path.join(brain, 'config/secrets.enc')).equals(bytes)).toBe(true);
  });
  it('preserves verified ciphertext, refuses conflicts and legacy data before teardown', () => {
    const brainDir = path.join(process.env.AGENT_DIR, 'preservation');
    const destination = path.join(process.env.AGENT_DIR, 'retained.enc');
    const old = process.env.TR_SECRETS_PASSWORD; process.env.TR_SECRETS_PASSWORD = 'fixture-preservation';
    try {
      saveSecretsSync(brainDir, { private_fixture: 'not-plaintext' });
      const bytes = fs.readFileSync(path.join(brainDir, 'config/secrets.enc'));
      expect(preserveCredentials({ brainDir, destination })).toEqual({ preserved: true, verified: true });
      expect(fs.readFileSync(destination).equals(bytes)).toBe(true);
      expect(fs.statSync(destination).mode & 0o777).toBe(0o600);
      fs.writeFileSync(destination, 'conflict');
      expect(() => preserveCredentials({ brainDir, destination })).toThrow('conflict');
      expect(fs.readFileSync(path.join(brainDir, 'config/secrets.enc')).equals(bytes)).toBe(true);
      fs.writeFileSync(path.join(brainDir, 'config/session-secret'), 'legacy');
      expect(() => preserveCredentials({ brainDir, destination })).toThrow('Legacy');
      fs.unlinkSync(path.join(brainDir, 'config/session-secret'));
      process.env.TR_SECRETS_PASSWORD = 'incorrect';
      expect(() => preserveCredentials({ brainDir, destination })).toThrow();
    } finally { if (old === undefined) delete process.env.TR_SECRETS_PASSWORD; else process.env.TR_SECRETS_PASSWORD = old; }
  });
  it('missing, weak or locked signing credentials never generate a fallback', () => {
    for (const value of [undefined, '', 'short']) {
      let writes = 0;
      const service = createSessionCredentials({ brainDir: 'fixture', load: () => ({ SESSION_SECRET: value }), save: () => writes++ });
      expect(() => service.signToken('dashboard', {})).toThrow(); expect(writes).toBe(0);
    }
    const locked = createSessionCredentials({ brainDir: 'fixture', load: () => { throw new Error('locked'); } });
    expect(() => locked.verifyToken('dashboard', 'invalid')).toThrow('locked');
  });
  it('tokens bind algorithm, audience, expiry and rotation without exporting keys', () => {
    let store = { SESSION_SECRET: 'a'.repeat(64), COLLAB_SESSION_SECRET: 'b'.repeat(64) };
    const service = createSessionCredentials({ brainDir: 'fixture', load: () => ({ ...store }), save: (_, values) => { store = values; } });
    const token = service.signToken('dashboard', { user: 'test' });
    expect(service.verifyToken('dashboard', token).user).toBe('test');
    expect(() => service.verifyToken('step-up', token)).toThrow();
    expect(() => service.verifyToken('collaboration', token)).toThrow();
    expect(() => service.signToken('dashboard', {}, { ttlSeconds: Infinity })).toThrow();
    service.rotateSession(); expect(() => service.verifyToken('dashboard', token)).toThrow();
    expect(JSON.stringify(service)).not.toContain(store.SESSION_SECRET);
  });
  it('collaboration passwords stay in auth and never use a legacy or ambient hash', async () => {
    let store = {};
    const service = createSessionCredentials({ brainDir: 'fixture', load: () => ({ ...store }), save: (_, values) => { store = values; } });
    await service.registerCollaborationPassword('Fixture.User', 'fixture-only-password');
    expect(await service.verifyCollaborationPassword('fixture.user', 'fixture-only-password')).toBe(true);
    expect(await service.verifyCollaborationPassword('fixture.user', 'wrong')).toBe(false);
    expect(await service.verifyCollaborationPassword('__proto__', 'wrong')).toBe(false);
    expect(JSON.stringify(store)).not.toContain('fixture-only-password');
    await expect(service.registerCollaborationPassword('Fixture.User', 'another-password')).rejects.toThrow('already exists');
  });
  it('password changes use one encrypted auth commit, preserve keys and invalidate sessions', async () => {
    const old = process.env.TR_SECRETS_PASSWORD; process.env.TR_SECRETS_PASSWORD = 'fixture-auth-password';
    try {
      const brain = process.env.TR_SECRETS_BRAIN;
      saveSecretsSync(brain, { SESSION_SECRET: 'c'.repeat(64), preserved: 'fixture-only' });
      const service = createSessionCredentials({ brainDir: brain });
      const token = service.signToken('dashboard', { user: 'test' });
      await service.setDashboardPassword('fixture-user-password');
      expect(await service.verifyDashboardPassword('fixture-user-password')).toBe(true);
      expect(await service.verifyDashboardPassword('incorrect')).toBe(false);
      expect(() => service.verifyToken('dashboard', token)).toThrow();
      expect(loadSecretsSync(brain).preserved).toBe('fixture-only');
      expect(fs.existsSync(path.join(brain, 'config/session-secret'))).toBe(false);
      expect(fs.readFileSync(path.join(brain, 'config/secrets.enc')).includes(Buffer.from('fixture-user-password'))).toBe(false);
    } finally { if (old === undefined) delete process.env.TR_SECRETS_PASSWORD; else process.env.TR_SECRETS_PASSWORD = old; }
  });
  it('explicit legacy migration verifies encrypted import before source cleanup and rejects conflicts', () => {
    const old = process.env.TR_SECRETS_PASSWORD; process.env.TR_SECRETS_PASSWORD = 'fixture-migration-password';
    try {
      const root = path.join(process.env.AGENT_DIR, 'legacy'), brain = path.join(process.env.AGENT_DIR, 'migration-target');
      fs.mkdirSync(path.join(root, 'config'), { recursive: true });
      fs.writeFileSync(path.join(root, 'config/session-secret'), 'd'.repeat(64));
      const result = migrateLegacyCredentials({ legacyBrainDir: root, brainDir: brain, removeLegacy: true });
      expect(result.legacyRemoved).toBe(true); expect(loadSecretsSync(brain).SESSION_SECRET).toBe('d'.repeat(64));
      expect(fs.existsSync(path.join(root, 'config/session-secret'))).toBe(false);
      fs.writeFileSync(path.join(root, 'config/session-secret'), 'e'.repeat(64));
      expect(() => migrateLegacyCredentials({ legacyBrainDir: root, brainDir: brain, removeLegacy: true })).toThrow('conflict');
      expect(fs.existsSync(path.join(root, 'config/session-secret'))).toBe(true);
    } finally { if (old === undefined) delete process.env.TR_SECRETS_PASSWORD; else process.env.TR_SECRETS_PASSWORD = old; }
  });
});
