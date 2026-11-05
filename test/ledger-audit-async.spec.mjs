import { test, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getSecret, setSecret, readSecretAudit } from '../src/secrets-store.mjs';

function brain() {
  process.env.TR_SECRETS_PASSWORD = 'audit-async-fixture';
  return fs.mkdtempSync(path.join(os.tmpdir(), 'auth-audit-async-'));
}
test('an audited read keeps the event loop running', async () => {
  const dir = brain();
  await setSecret(dir, 'FIXTURE_KEY', 'fixture-value', { actor: 'test' });
  let ticks = 0;
  const timer = setInterval(() => { ticks += 1; }, 5);
  const result = await getSecret(dir, 'FIXTURE_KEY', { actor: 'test' });
  clearInterval(timer);
  expect(result.value).toBe('fixture-value');
  expect(ticks).toBeGreaterThan(5);
  expect(readSecretAudit(dir, { limit: 1 })[0]).toMatchObject({ action: 'get', key: 'FIXTURE_KEY' });
  fs.rmSync(dir, { recursive: true, force: true });
}, 30000);

test('a read whose audit row cannot be committed returns no value', async () => {
  const dir = brain();
  await setSecret(dir, 'FIXTURE_KEY', 'fixture-value', { actor: 'test' });
  fs.mkdirSync(path.join(dir, 'logs', '.ssss', '.mutation-lock'));
  await expect(getSecret(dir, 'FIXTURE_KEY', { actor: 'test' })).rejects.toThrow(/busy/);
  fs.rmSync(dir, { recursive: true, force: true });
}, 30000);
