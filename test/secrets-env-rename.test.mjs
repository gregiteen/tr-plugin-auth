import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildEnvProjection, exportEnvToProject } from '../src/secrets-env-export.mjs';
import { setSecret } from '../src/secrets-store.mjs';

function tmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('rename writes a store key under the env name an app expects', async () => {
  // Production apps read TELNYX_API_KEY, but each app must own a distinct
  // credential in the store (ULTRACHAT_TELNYX_API_KEY, FESTECH_TELNYX_API_KEY).
  // Without rename an app either shares one value across products or keeps
  // reading a stale one — the leak that broke Telnyx auth on the droplet.
  const brain = tmpDir('tr-rename-brain-');
  const project = tmpDir('tr-rename-proj-');
  const prev = process.env.TR_SECRETS_PASSWORD;
  process.env.TR_SECRETS_PASSWORD = 'test-only-password-for-aes-gcm';
  try {
    await setSecret(brain, 'ULTRACHAT_TELNYX_API_KEY', 'ultrachat-only-value-654321', {
      provider: 'telnyx',
      scope: 'global',
    });

    const r = await exportEnvToProject(brain, project, {
      example: true,
      keys: ['ULTRACHAT_TELNYX_API_KEY'],
      rename: { ULTRACHAT_TELNYX_API_KEY: 'TELNYX_API_KEY' },
    });

    const body = fs.readFileSync(r.envPath, 'utf8');
    assert.match(body, /^TELNYX_API_KEY=ultrachat-only-value-654321$/m);
    assert.doesNotMatch(body, /^ULTRACHAT_TELNYX_API_KEY=/m);

    const example = fs.readFileSync(r.examplePath, 'utf8');
    assert.match(example, /^TELNYX_API_KEY=$/m);
    assert.doesNotMatch(example, /^ULTRACHAT_TELNYX_API_KEY=/m);

    const proj = await buildEnvProjection(brain, {
      keys: ['ULTRACHAT_TELNYX_API_KEY'],
      rename: { ULTRACHAT_TELNYX_API_KEY: 'TELNYX_API_KEY' },
      projectPath: project,
    });
    assert.deepEqual(proj.keys, ['ULTRACHAT_TELNYX_API_KEY']);
  } finally {
    fs.rmSync(brain, { recursive: true, force: true });
    fs.rmSync(project, { recursive: true, force: true });
    if (prev === undefined) delete process.env.TR_SECRETS_PASSWORD;
    else process.env.TR_SECRETS_PASSWORD = prev;
  }
});

test('rename leaves unrelated keys untouched', async () => {
  const brain = tmpDir('tr-rename-brain2-');
  const project = tmpDir('tr-rename-proj2-');
  const prev = process.env.TR_SECRETS_PASSWORD;
  process.env.TR_SECRETS_PASSWORD = 'test-only-password-for-aes-gcm';
  try {
    await setSecret(brain, 'FESTECH_TELNYX_API_KEY', 'festech-only-value-111111', {
      provider: 'telnyx',
      scope: 'global',
    });
    await setSecret(brain, 'OPENROUTER_API_KEY', 'openrouter-value-222222', {
      provider: 'openrouter',
      scope: 'global',
    });

    const r = await exportEnvToProject(brain, project, {
      keys: ['FESTECH_TELNYX_API_KEY', 'OPENROUTER_API_KEY'],
      rename: { FESTECH_TELNYX_API_KEY: 'TELNYX_API_KEY' },
    });
    const body = fs.readFileSync(r.envPath, 'utf8');
    assert.match(body, /^TELNYX_API_KEY=festech-only-value-111111$/m);
    assert.match(body, /^OPENROUTER_API_KEY=openrouter-value-222222$/m);
    assert.doesNotMatch(body, /^FESTECH_TELNYX_API_KEY=/m);
  } finally {
    fs.rmSync(brain, { recursive: true, force: true });
    fs.rmSync(project, { recursive: true, force: true });
    if (prev === undefined) delete process.env.TR_SECRETS_PASSWORD;
    else process.env.TR_SECRETS_PASSWORD = prev;
  }
});
