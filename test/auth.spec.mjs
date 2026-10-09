import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(__dirname, '..');
const CLI_PATH = path.join(PLUGIN_ROOT, 'cli.mjs');
const PLUGIN_JSON = path.join(PLUGIN_ROOT, 'plugin.json');

describe('Auth Plugin Contract & Manifest', () => {
  it('has a valid plugin.json with card_face configuration', () => {
    assert.ok(fs.existsSync(PLUGIN_JSON));
    const manifest = JSON.parse(fs.readFileSync(PLUGIN_JSON, 'utf8'));
    assert.equal(manifest.id, 'auth');
    assert.ok(manifest.card_face);
    assert.equal(manifest.card_face.skin, 'winamp-classic');
    assert.ok(manifest.card_face.quick_actions.length >= 4);
    const subNames = manifest.cli.subcommands.map((s) => s.name);
    assert.ok(subNames.includes('status'));
    assert.ok(subNames.includes('audit'));
    assert.ok(subNames.includes('rotate'));
    assert.ok(subNames.includes('passkey'));
    assert.ok(subNames.includes('google'));
  });

  it('exposes executable ui/card.js and ui/panel.js', () => {
    const cardJs = path.join(PLUGIN_ROOT, 'ui', 'card.js');
    const panelJs = path.join(PLUGIN_ROOT, 'ui', 'panel.js');
    assert.ok(fs.existsSync(cardJs));
    assert.ok(fs.existsSync(panelJs));

    const cardContent = fs.readFileSync(cardJs, 'utf8');
    assert.ok(cardContent.includes('tr-auth-card'));
    assert.ok(cardContent.includes('AuthCard'));

    const panelContent = fs.readFileSync(panelJs, 'utf8');
    assert.ok(panelContent.includes('tr-auth-panel'));
    assert.ok(panelContent.includes('AuthPanel'));
  });
});

describe('Auth CLI Operations', () => {
  it('runs auth --help successfully', () => {
    const res = spawnSync('node', [CLI_PATH, '--help'], { encoding: 'utf8' });
    assert.equal(res.status, 0);
    assert.ok(res.stdout.includes('total-recall auth'));
    assert.ok(res.stdout.includes('status'));
    assert.ok(res.stdout.includes('audit'));
    assert.ok(res.stdout.includes('rotate'));
    assert.ok(res.stdout.includes('passkey'));
    assert.ok(res.stdout.includes('google'));
  });

  it('runs auth status --json successfully', () => {
    const res = spawnSync('node', [CLI_PATH, 'status', '--json'], { encoding: 'utf8' });
    assert.equal(res.status, 0);
    const json = JSON.parse(res.stdout);
    assert.ok(json.passkey);
    assert.equal(json.passkey.enabled, true);
    assert.ok(json.google_oauth2);
  });

  it('runs auth passkey list --json successfully', () => {
    const res = spawnSync('node', [CLI_PATH, 'passkey', 'list', '--json'], { encoding: 'utf8' });
    assert.equal(res.status, 0);
    const json = JSON.parse(res.stdout);
    assert.ok(Array.isArray(json.passkeys));
  });

  it('runs auth session --json successfully', () => {
    const res = spawnSync('node', [CLI_PATH, 'session', '--json'], { encoding: 'utf8' });
    assert.equal(res.status, 0);
    const json = JSON.parse(res.stdout);
    assert.equal(json.mode, 'secure-http-only-cookie');
    assert.equal(json.ttl_hours, 24);
  });

  it('returns exit code 2 when Google OAuth is unconfigured without secrets', () => {
    const res = spawnSync('node', [CLI_PATH, 'google', '--json'], {
      encoding: 'utf8',
      env: { ...process.env, GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' },
    });
    assert.equal(res.status, 2);
    const json = JSON.parse(res.stdout);
    assert.equal(json.configured, false);
  });

  it('returns auth URL when Google credentials are provided in env', () => {
    const res = spawnSync('node', [CLI_PATH, 'google', '--json'], {
      encoding: 'utf8',
      env: {
        ...process.env,
        GOOGLE_CLIENT_ID: 'test-google-client-id.apps.googleusercontent.com',
        GOOGLE_CLIENT_SECRET: 'test-client-secret',
        TR_HOST: 'http://localhost:3000',
      },
    });
    assert.equal(res.status, 0);
    const json = JSON.parse(res.stdout);
    assert.equal(json.configured, true);
    assert.ok(json.auth_url.includes('accounts.google.com'));
  });

  it('runs auth audit --json and returns security baseline findings', () => {
    const res = spawnSync('node', [CLI_PATH, 'audit', '--json'], { encoding: 'utf8' });
    const json = JSON.parse(res.stdout);
    assert.equal(json.audit, 'Total Recall Auth Security Baseline');
    assert.ok(Array.isArray(json.findings));
  });

  it('runs auth rotate --json to cycle session credentials safely', () => {
    const res = spawnSync('node', [CLI_PATH, 'rotate', '--json'], { encoding: 'utf8' });
    const json = JSON.parse(res.stdout);
    assert.ok(json.rotated !== undefined);
  });
});
