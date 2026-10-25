import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.TR_SECRETS_PASSWORD = 'merge-fixture-password-only';
process.env.TR_SECRETS_NO_KEYCHAIN = '1';
const { setSecret, getSecret, listSecretsMeta } = await import('../src/secrets-store.mjs');
const { mergeStore } = await import('../src/secrets-merge.mjs');

async function stores() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-merge-'));
  const target = path.join(root, 'global');
  const source = path.join(root, 'repo');
  await setSecret(target, 'SHARED_SAME', 'same-value-1111', { provider: 'p' });
  await setSecret(target, 'DIFFERS', 'target-value-2222', { provider: 'p' });
  await setSecret(source, 'SHARED_SAME', 'same-value-1111', { provider: 'p', repos: ['app'] });
  await setSecret(source, 'DIFFERS', 'source-value-3333', { provider: 'p' });
  await setSecret(source, 'ONLY_SOURCE', 'only-value-4444', { provider: 'p', tags: ['billing'] });
  return { root, target, source };
}
const value = async (dir, key) => (await getSecret(dir, key)).value;
const meta = async (dir, key) => (await listSecretsMeta(dir)).find((r) => r.key === key);

test('a dry run reports and writes nothing; no value appears in the report', async () => {
  const s = await stores();
  try {
    const r = await mergeStore(s.target, s.source, { repo: 'app' });
    assert.equal(r.applied, false);
    assert.deepEqual(r.imported.map((x) => x.key), ['ONLY_SOURCE']);
    assert.deepEqual(r.same.map((x) => x.key), ['SHARED_SAME']);
    assert.deepEqual(r.conflicts.map((x) => x.key), ['DIFFERS']);
    assert.equal(await value(s.target, 'ONLY_SOURCE'), undefined);
    assert.doesNotMatch(JSON.stringify(r), /value-\d{4}/);
  } finally {
    fs.rmSync(s.root, { recursive: true, force: true });
  }
});

test('apply imports missing keys with their binding and never overwrites a conflict', async () => {
  const s = await stores();
  try {
    const r = await mergeStore(s.target, s.source, { repo: 'app', tags: 'merged', bindSame: true, apply: true });
    assert.equal(r.applied, true);
    assert.equal(await value(s.target, 'ONLY_SOURCE'), 'only-value-4444');
    assert.deepEqual((await meta(s.target, 'ONLY_SOURCE')).repos, ['app']);
    assert.deepEqual([...(await meta(s.target, 'ONLY_SOURCE')).tags].sort(), ['billing', 'merged']);
    assert.deepEqual((await meta(s.target, 'SHARED_SAME')).repos, ['app']);
    assert.equal(await value(s.target, 'DIFFERS'), 'target-value-2222');
  } finally {
    fs.rmSync(s.root, { recursive: true, force: true });
  }
});

test('a conflict is settled only by naming it: take the source value or import it under a new name', async () => {
  const s = await stores();
  try {
    await mergeStore(s.target, s.source, { rename: { DIFFERS: 'APP_DIFFERS' }, repo: 'app', apply: true });
    assert.equal(await value(s.target, 'DIFFERS'), 'target-value-2222');
    assert.equal(await value(s.target, 'APP_DIFFERS'), 'source-value-3333');
    assert.deepEqual((await meta(s.target, 'APP_DIFFERS')).repos, ['app']);

    const t = await mergeStore(s.target, s.source, { take: ['DIFFERS'], apply: true });
    assert.equal(t.taken[0].key, 'DIFFERS');
    assert.equal(await value(s.target, 'DIFFERS'), 'source-value-3333');
    assert.notEqual(t.taken[0].replaced.fingerprint, t.taken[0].with.fingerprint);
  } finally {
    fs.rmSync(s.root, { recursive: true, force: true });
  }
});

test('bad requests are refused before anything is written', async () => {
  const s = await stores();
  try {
    await assert.rejects(mergeStore(s.target, s.target), /source store is the target/);
    await assert.rejects(mergeStore(s.target, s.source, { take: ['NOPE'], apply: true }), /not in the source/);
    await assert.rejects(mergeStore(s.target, s.source, { rename: { DIFFERS: 'SHARED_SAME' }, apply: true }), /already holds a different value/);
    assert.equal(await value(s.target, 'ONLY_SOURCE'), undefined);
  } finally {
    fs.rmSync(s.root, { recursive: true, force: true });
  }
});

test('equal keys gain the binding only with bindSame', async () => {
  const s = await stores();
  try {
    await mergeStore(s.target, s.source, { repo: 'clone', apply: true });
    assert.deepEqual((await meta(s.target, 'SHARED_SAME')).repos, []);
    await mergeStore(s.target, s.source, { repo: 'app', bindSame: true, apply: true });
    assert.deepEqual((await meta(s.target, 'SHARED_SAME')).repos, ['app']);
  } finally {
    fs.rmSync(s.root, { recursive: true, force: true });
  }
});

test('datesFromSource restores an older value date only where the value is identical', async () => {
  const s = await stores();
  try {
    const before = (await meta(s.source, 'SHARED_SAME')).updated_at;
    // Re-setting an unchanged value bumps its date, the way the bad label edits did.
    await setSecret(s.target, 'SHARED_SAME', 'same-value-1111', { provider: 'p' });
    await setSecret(s.target, 'DIFFERS', 'target-value-2222', { provider: 'p' });
    const bumpedDiffers = (await meta(s.target, 'DIFFERS')).updated_at;
    const r = await mergeStore(s.target, s.source, { datesFromSource: true, apply: true });
    assert.equal(r.redated, 1);
    assert.equal((await meta(s.target, 'SHARED_SAME')).updated_at, before);
    assert.equal((await meta(s.target, 'DIFFERS')).updated_at, bumpedDiffers);
  } finally {
    fs.rmSync(s.root, { recursive: true, force: true });
  }
});

test('metadata writes never move the value date', async () => {
  const s = await stores();
  try {
    const { updateSecretMeta } = await import('../src/secrets-store.mjs');
    const before = (await meta(s.target, 'DIFFERS')).updated_at;
    await updateSecretMeta(s.target, 'DIFFERS', { tracking_status: 'ok', tags: ['x'], scope: 'global' });
    const row = await meta(s.target, 'DIFFERS');
    assert.equal(row.updated_at, before);
  } finally {
    fs.rmSync(s.root, { recursive: true, force: true });
  }
});
