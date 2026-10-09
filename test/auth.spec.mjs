import { describe, it, expect } from 'vitest';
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
    expect(fs.existsSync(PLUGIN_JSON)).toBe(true);
    const manifest = JSON.parse(fs.readFileSync(PLUGIN_JSON, 'utf8'));
    expect(manifest.id).toBe('auth');
    expect(manifest.card_face).toBeDefined();
    expect(manifest.card_face.skin).toBe('winamp-classic');
    expect(manifest.card_face.quick_actions.length).toBeGreaterThanOrEqual(4);
    expect(manifest.cli.subcommands.map((s) => s.name)).toContain('status');
    expect(manifest.cli.subcommands.map((s) => s.name)).toContain('passkey');
    expect(manifest.cli.subcommands.map((s) => s.name)).toContain('google');
  });

  it('exposes executable ui/card.js and ui/panel.js', () => {
    const cardJs = path.join(PLUGIN_ROOT, 'ui', 'card.js');
    const panelJs = path.join(PLUGIN_ROOT, 'ui', 'panel.js');
    expect(fs.existsSync(cardJs)).toBe(true);
    expect(fs.existsSync(panelJs)).toBe(true);

    const cardContent = fs.readFileSync(cardJs, 'utf8');
    expect(cardContent).toContain('tr-auth-card');
    expect(cardContent).toContain('AuthCard');

    const panelContent = fs.readFileSync(panelJs, 'utf8');
    expect(panelContent).toContain('tr-auth-panel');
    expect(panelContent).toContain('AuthPanel');
  });
});

describe('Auth CLI Operations', () => {
  it('runs auth --help successfully', () => {
    const res = spawnSync('node', [CLI_PATH, '--help'], { encoding: 'utf8' });
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('total-recall auth');
    expect(res.stdout).toContain('status');
    expect(res.stdout).toContain('passkey');
    expect(res.stdout).toContain('google');
  });

  it('runs auth status --json successfully', () => {
    const res = spawnSync('node', [CLI_PATH, 'status', '--json'], { encoding: 'utf8' });
    expect(res.status).toBe(0);
    const json = JSON.parse(res.stdout);
    expect(json.passkey).toBeDefined();
    expect(json.passkey.enabled).toBe(true);
    expect(json.google_oauth2).toBeDefined();
  });

  it('runs auth passkey list --json successfully', () => {
    const res = spawnSync('node', [CLI_PATH, 'passkey', 'list', '--json'], { encoding: 'utf8' });
    expect(res.status).toBe(0);
    const json = JSON.parse(res.stdout);
    expect(Array.isArray(json.passkeys)).toBe(true);
  });

  it('runs auth session --json successfully', () => {
    const res = spawnSync('node', [CLI_PATH, 'session', '--json'], { encoding: 'utf8' });
    expect(res.status).toBe(0);
    const json = JSON.parse(res.stdout);
    expect(json.mode).toBe('secure-http-only-cookie');
    expect(json.ttl_hours).toBe(24);
  });

  it('returns exit code 2 when Google OAuth is unconfigured without secrets', () => {
    const res = spawnSync('node', [CLI_PATH, 'google', '--json'], {
      encoding: 'utf8',
      env: { ...process.env, GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' },
    });
    // Exit code 2 indicates unconfigured provider
    expect(res.status).toBe(2);
    const json = JSON.parse(res.stdout);
    expect(json.configured).toBe(false);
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
    expect(res.status).toBe(0);
    const json = JSON.parse(res.stdout);
    expect(json.configured).toBe(true);
    expect(json.auth_url).toContain('accounts.google.com');
  });
});
