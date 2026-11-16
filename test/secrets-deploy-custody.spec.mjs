import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CANARY = 'CANARY-deploy-custody-7f3a9c';
const PASSWORD_CANARY = 'PWCANARY-dash-51c2e8';
// Every ssh/scp call is recorded; the fake remote holds an existing .env.
const remote = { file: '', calls: [], fail: false, failRead: false, exec: null, stderr: 'connection refused', out: null, outStatus: 0 };
const unwrap = (cmd) => cmd.replace(/^sh -c '/, '').replace(/'$/, '').split("'\\''").join("'");
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    spawnSync: (cmd, args, opts) => {
      remote.calls.push({ cmd, args, input: opts?.input });
      const command = args[args.length - 1];
      if (remote.out != null && cmd === 'ssh') return { status: remote.outStatus, stdout: remote.out, stderr: 'remote-noise' };
      if (remote.exec && cmd === 'ssh') {
        // Run the exact remote command under a real POSIX shell with HOME set to a fixture directory.
        return actual.spawnSync('/bin/sh', ['-c', command], { input: opts?.input, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: remote.exec }, cwd: remote.exec });
      }
      if (typeof command === 'string' && command.startsWith("sh -c 'cat ")) {
        if (remote.failRead) return { status: 255, stdout: '', stderr: remote.stderr };
        return { status: 0, stdout: remote.file, stderr: '' };
      }
      if (remote.fail) return { status: 255, stdout: '', stderr: remote.stderr };
      if (opts?.input != null && typeof command === 'string' && command.includes('cat >')) remote.file = opts.input;
      return { status: 0, stdout: '', stderr: '' };
    },
  };
});

const { provisionDeployTarget, runRemoteWithStdin, retrieveRemotePat } = await import('../src/secrets-deploy-custody.mjs');
const { setSecret } = await import('../src/secrets-store.mjs');
const { addRemoteTarget, deployEnvToRemote } = await import('../src/secrets-remote-deploy.mjs');

describe('deploy custody', () => {
  let brainDir;
  const prev = process.env.TR_SECRETS_PASSWORD;
  const target = { host: 'example.invalid', user: 'root', remoteDir: '/root/.agent/skills/total-recall', sshOpts: ['-i', '/k'] };
  beforeEach(async () => {
    brainDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-custody-'));
    fs.mkdirSync(path.join(brainDir, 'config'), { recursive: true });
    process.env.TR_SECRETS_PASSWORD = 'test-only-password-for-aes-gcm';
    remote.file = ''; remote.calls = []; remote.fail = false; remote.failRead = false; remote.exec = null; remote.stderr = 'connection refused'; remote.out = null; remote.outStatus = 0;
  });
  afterEach(() => {
    fs.rmSync(brainDir, { recursive: true, force: true });
    if (prev === undefined) delete process.env.TR_SECRETS_PASSWORD; else process.env.TR_SECRETS_PASSWORD = prev;
  });

  it('fails closed without a local store and sends nothing', async () => {
    const r = await provisionDeployTarget(brainDir, target, { keys: ['GOOGLE_API_KEY'] });
    expect(r).toMatchObject({ ok: false, code: 'store-missing' });
    expect(r.action).toMatch(/auth secret set/);
    expect(remote.calls).toHaveLength(0);
  });

  it('fails closed naming missing keys and never broadens to the store', async () => {
    await setSecret(brainDir, 'OTHER_KEY', 'unrelated-value');
    const r = await provisionDeployTarget(brainDir, target, { keys: ['GOOGLE_API_KEY'] });
    expect(r).toMatchObject({ ok: false, code: 'keys-missing', missing: ['GOOGLE_API_KEY'] });
    expect(remote.calls).toHaveLength(0);
  });

  it('reports no-keys-selected explicitly instead of copying everything', async () => {
    await setSecret(brainDir, 'OTHER_KEY', 'unrelated-value');
    const r = await provisionDeployTarget(brainDir, target, { keys: [] });
    expect(r).toMatchObject({ ok: true, provisioned: false, code: 'no-keys-selected' });
    expect(remote.calls).toHaveLength(0);
  });

  it('provisions only named keys over stdin, preserves remote content, keeps the canary out of argv and outcome', async () => {
    await setSecret(brainDir, 'GOOGLE_API_KEY', CANARY);
    await setSecret(brainDir, 'OTHER_KEY', 'must-not-leave-this-machine');
    remote.file = 'KEEP_ME=1\n# BEGIN TOTAL-RECALL-SECRETS\nPRE_EXISTING=remote-value\n# END TOTAL-RECALL-SECRETS\n';
    const r = await provisionDeployTarget(brainDir, target, { keys: ['GOOGLE_API_KEY'] });
    expect(r).toMatchObject({ ok: true, provisioned: true, keys: ['GOOGLE_API_KEY'], count: 1 });
    expect(JSON.stringify(r)).not.toContain(CANARY);
    expect(JSON.stringify(remote.calls.map((c) => [c.cmd, c.args]))).not.toContain(CANARY);
    expect(remote.calls.some((c) => c.cmd === 'scp')).toBe(false);
    expect(remote.file).toContain(`GOOGLE_API_KEY=${CANARY}`);
    expect(remote.file).toContain('KEEP_ME=1');
    expect(remote.file).toContain('PRE_EXISTING=remote-value');
    expect(remote.file).not.toContain('must-not-leave-this-machine');
    expect(remote.file).not.toContain('OTHER_KEY');
    const write = remote.calls.find((c) => c.input);
    expect(write.args.join(' ')).toMatch(/mkdir -p/);
    expect(write.args.at(-1)).toMatch(/^sh -c '/);
  });

  it('propagates a failed remote write as a fail-closed outcome', async () => {
    await setSecret(brainDir, 'GOOGLE_API_KEY', CANARY);
    remote.fail = true;
    remote.stderr = `leaked ${CANARY} from remote`;
    const r = await provisionDeployTarget(brainDir, target, { keys: ['GOOGLE_API_KEY'] });
    expect(r).toMatchObject({ ok: false, code: 'remote-commit-unknown' });
    expect(r.message).not.toMatch(/was not replaced/);
    expect(r.action).toMatch(/remote verify/);
    expect(JSON.stringify(r)).not.toContain(CANARY);
    expect(JSON.stringify(r)).not.toContain('leaked');
  });

  it('runRemoteWithStdin puts the secret on stdin only and reports remote failure', () => {
    const ok = runRemoteWithStdin(target, 'run-fixed-command', { stdin: `${PASSWORD_CANARY}\n` });
    expect(ok.ok).toBe(true);
    const call = remote.calls.at(-1);
    expect(call.input).toContain(PASSWORD_CANARY);
    expect(JSON.stringify(call.args)).not.toContain(PASSWORD_CANARY);
    expect(remote.calls.filter((c) => c.input != null)).toHaveLength(1);
    remote.fail = true;
    expect(runRemoteWithStdin(target, 'run-fixed-command', { stdin: 'x' })).toMatchObject({ ok: false, code: 'remote-run-failed', status: 255 });
  });

  it('refuses a key bound to another repository before any SSH call', async () => {
    await setSecret(brainDir, 'GOOGLE_API_KEY', CANARY, { repos: ['other-repo'] });
    const r = await provisionDeployTarget(brainDir, target, { keys: ['GOOGLE_API_KEY'], projectPath: '/work/this-repo' });
    expect(r).toMatchObject({ ok: false, code: 'keys-not-bound', foreign: ['GOOGLE_API_KEY'] });
    expect(remote.calls).toHaveLength(0);
    // No project path means only unbound keys qualify; the process cwd is never consulted.
    const none = await provisionDeployTarget(brainDir, target, { keys: ['GOOGLE_API_KEY'] });
    expect(none).toMatchObject({ ok: false, code: 'keys-not-bound' });
    expect(remote.calls).toHaveLength(0);
  });

  it('provisions a key bound to the explicit project path', async () => {
    await setSecret(brainDir, 'GOOGLE_API_KEY', CANARY, { repos: ['this-repo'] });
    const r = await provisionDeployTarget(brainDir, target, { keys: ['GOOGLE_API_KEY'], projectPath: '/work/this-repo' });
    expect(r).toMatchObject({ ok: true, provisioned: true });
    expect(remote.file).toContain(`GOOGLE_API_KEY=${CANARY}`);
  });

  it('rejects a relative project path and makes no SSH call', async () => {
    await setSecret(brainDir, 'GOOGLE_API_KEY', CANARY);
    const r = await provisionDeployTarget(brainDir, target, { keys: ['GOOGLE_API_KEY'], projectPath: 'relative/repo' });
    expect(r).toMatchObject({ ok: false, code: 'invalid-project-path' });
    expect(remote.calls).toHaveLength(0);
  });

  it('denies unsafe hosts, users, directories, filenames and SSH options without any SSH call', async () => {
    await setSecret(brainDir, 'GOOGLE_API_KEY', CANARY);
    const bad = [
      { ...target, host: '-oProxyCommand=touch x' },
      { ...target, host: 'a b' },
      { ...target, user: 'root;id' },
      { ...target, remoteDir: '/srv/$(id)' },
      { ...target, remoteDir: '/srv/../etc' },
      { ...target, remoteDir: "/srv/a'b" },
      { ...target, filename: '.env;id' },
      { ...target, port: 22.5 },
      { ...target, sshOpts: ['-o', 'ProxyCommand=touch x'] },
      { ...target, sshOpts: ['-o', 'StrictHostKeyChecking=no'] },
      { ...target, sshOpts: ['-F', '/etc/passwd'] },
      { ...target, sshOpts: ['-i', 'relative-key'] },
    ];
    for (const t of bad) {
      expect(await provisionDeployTarget(brainDir, t, { keys: ['GOOGLE_API_KEY'] })).toMatchObject({ ok: false, code: 'invalid-target' });
      expect(runRemoteWithStdin(t, 'fixed', { stdin: 'x' })).toMatchObject({ ok: false, code: 'invalid-target' });
    }
    expect(remote.calls).toHaveLength(0);
  });

  it('keeps destination and temp paths shell-safe and resolves relative dirs under HOME', async () => {
    await setSecret(brainDir, 'GOOGLE_API_KEY', CANARY);
    await provisionDeployTarget(brainDir, { ...target, remoteDir: '.agent/skills/total-recall' }, { keys: ['GOOGLE_API_KEY'] });
    const write = unwrap(remote.calls.find((c) => c.input).args.at(-1));
    expect(write).toContain(`"$HOME"/'.agent/skills/total-recall/.env'.tr-tmp.$$`);
    expect(write).toContain(`mkdir -p "$HOME"/'.agent/skills/total-recall'`);
    expect(write).not.toContain('~');
    expect(write).not.toMatch(/TMP="[^$]/);

    // The registry path is unrestricted text, so quoting alone must neutralize it.
    addRemoteTarget(brainDir, { name: 'odd', host: 'example.invalid', remotePath: "/srv/a'b$(touch pwned)`id`", filename: '.env' });
    remote.calls = [];
    await deployEnvToRemote(brainDir, 'odd', { keys: ['GOOGLE_API_KEY'], projectPath: brainDir });
    const odd = unwrap(remote.calls.find((c) => c.input).args.at(-1));
    expect(odd).toContain(`TMP='/srv/a'\\''b$(touch pwned)\`id\`/.env'.tr-tmp.$$`);
    const outsideQuotes = odd.split("'\\''").join('').replace(/'[^']*'/g, '');
    expect(outsideQuotes).not.toMatch(/\$\(|`|pwned/);
  });

  it('reports a failed remote read as nothing written', async () => {
    await setSecret(brainDir, 'GOOGLE_API_KEY', CANARY);
    remote.failRead = true;
    remote.stderr = `denied ${CANARY}`;
    const r = await provisionDeployTarget(brainDir, target, { keys: ['GOOGLE_API_KEY'] });
    expect(r).toMatchObject({ ok: false, code: 'remote-read-failed' });
    expect(r.message).toMatch(/nothing was written/);
    expect(JSON.stringify(r)).not.toContain(CANARY);
    expect(remote.calls.some((c) => c.input != null)).toBe(false);
  });

  it('rejects a non-array key list and non-string keys with a curated error', async () => {
    for (const keys of ['GOOGLE_API_KEY', { 0: 'A' }, 5]) {
      expect(await provisionDeployTarget(brainDir, target, { keys })).toMatchObject({ ok: false, code: 'invalid-keys' });
    }
    expect(await provisionDeployTarget(brainDir, target, { keys: [{ toString: () => 'A' }, null] })).toMatchObject({ ok: false, code: 'invalid-key-name' });
    expect(await provisionDeployTarget(brainDir, target, null)).toMatchObject({ ok: false, code: 'invalid-keys' });
    expect(remote.calls).toHaveLength(0);
  });

  it('refuses a key whose metadata row is missing or malformed instead of treating it as global', async () => {
    await setSecret(brainDir, 'GOOGLE_API_KEY', CANARY);
    vi.resetModules();
    vi.doMock('../src/secrets-store.mjs', async (orig) => {
      const actual = await orig();
      return { ...actual, listSecretsMeta: async () => globalThis.__metaRows };
    });
    const mod = await import('../src/secrets-deploy-custody.mjs');
    for (const rows of [[], [{ key: 'GOOGLE_API_KEY' }], [{ key: 'GOOGLE_API_KEY', repos: 'x' }], [{ key: 'OTHER', repos: [] }],
      [{ key: 'GOOGLE_API_KEY', repos: [], binding_error: 'ambiguous' }], [{ key: 'GOOGLE_API_KEY', repos: [], project_path: 5 }]]) {
      globalThis.__metaRows = rows;
      expect(await mod.provisionDeployTarget(brainDir, target, { keys: ['GOOGLE_API_KEY'] })).toMatchObject({ ok: false, code: 'keys-metadata-invalid' });
    }
    expect(remote.calls).toHaveLength(0);
    vi.doUnmock('../src/secrets-store.mjs');
    vi.resetModules();
  });

  describe('retrieveRemotePat', () => {
    const TOKEN = 'tr_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6';
    const patTarget = { host: 'example.invalid', user: 'root', sshOpts: ['-i', '/k'] };
    const printed = `Name:  deploy\nID:    8f1c0d2e-1111-4222-8333-944455556666\nScopes: health:read\nExpires: never\nToken: ${TOKEN}\n`;

    it('stores the token in Auth and returns only the key name and token id', async () => {
      remote.out = printed;
      const r = await retrieveRemotePat(brainDir, patTarget, 'fixed-generate-command');
      expect(r).toEqual({ ok: true, stored: true, key: 'TR_REMOTE_PAT_EXAMPLE_INVALID', id: '8f1c0d2e-1111-4222-8333-944455556666' });
      expect(JSON.stringify(r)).not.toContain(TOKEN);
      const { getSecret } = await import('../src/secrets-store.mjs');
      expect((await getSecret(brainDir, 'TR_REMOTE_PAT_EXAMPLE_INVALID')).value).toBe(TOKEN);
      const call = remote.calls.at(-1);
      expect(JSON.stringify(call.args)).not.toContain(TOKEN);
      expect(call.args.at(-1)).toBe('fixed-generate-command');
    });

    it('fails explicitly on a nonzero exit and stores nothing', async () => {
      remote.out = printed; remote.outStatus = 1;
      const r = await retrieveRemotePat(brainDir, patTarget, 'fixed-generate-command');
      expect(r).toMatchObject({ ok: false, code: 'remote-pat-failed', status: 1 });
      expect(JSON.stringify(r)).not.toContain(TOKEN);
      expect(JSON.stringify(r)).not.toContain('remote-noise');
      expect(fs.existsSync(path.join(brainDir, 'config', 'secrets.enc'))).toBe(false);
    });

    it('fails explicitly when exit is zero but no token is readable', async () => {
      remote.out = 'npm warn something\n';
      expect(await retrieveRemotePat(brainDir, patTarget, 'fixed-generate-command')).toMatchObject({ ok: false, code: 'remote-pat-unreadable' });
    });

    it('names the remote token id when the local store write fails', async () => {
      remote.out = printed;
      const bad = await retrieveRemotePat(brainDir, patTarget, 'fixed-generate-command', { secretKey: 'bad key' });
      expect(bad).toMatchObject({ ok: false, code: 'invalid-key-name' });
      // A regular file where the config directory belongs makes the Auth write fail.
      fs.rmSync(path.join(brainDir, 'config'), { recursive: true, force: true });
      fs.writeFileSync(path.join(brainDir, 'config'), 'not a directory');
      const stored = await retrieveRemotePat(brainDir, patTarget, 'fixed-generate-command');
      expect(stored).toMatchObject({ ok: false, code: 'pat-store-failed', id: '8f1c0d2e-1111-4222-8333-944455556666' });
      expect(JSON.stringify(stored)).not.toContain(TOKEN);
    });

    it('refuses unsafe targets and multi-line commands without any SSH call', async () => {
      remote.out = printed;
      expect(await retrieveRemotePat(brainDir, { host: '-oProxyCommand=x' }, 'cmd')).toMatchObject({ ok: false, code: 'invalid-target' });
      expect(await retrieveRemotePat(brainDir, patTarget, 'a\nb')).toMatchObject({ ok: false, code: 'invalid-command' });
      expect(remote.calls).toHaveLength(0);
    });
  });

  it('writes through a real POSIX shell under the remote HOME, including hostile registry paths', async () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-home-'));
    try {
      await setSecret(brainDir, 'GOOGLE_API_KEY', CANARY);
      remote.exec = home;
      const dir = path.join(home, '.agent/skills/total-recall');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, '.env'), 'KEEP_ME=1\n');
      const r = await provisionDeployTarget(brainDir, { ...target, remoteDir: '.agent/skills/total-recall' }, { keys: ['GOOGLE_API_KEY'] });
      expect(r).toMatchObject({ ok: true, provisioned: true });
      const body = fs.readFileSync(path.join(dir, '.env'), 'utf8');
      expect(body).toContain('KEEP_ME=1');
      expect(body).toContain(`GOOGLE_API_KEY=${CANARY}`);
      expect(fs.statSync(path.join(dir, '.env')).mode & 0o777).toBe(0o600);
      expect(fs.readdirSync(dir).filter((f) => f.includes('tr-tmp'))).toEqual([]);

      // The payload has no slash, so an escape would run `touch pwned` in the shell's cwd (the fixture HOME).
      addRemoteTarget(brainDir, { name: 'odd', host: 'example.invalid', remotePath: `${home}/odd'$(touch pwned)\`touch pwned2\``, filename: '.env' });
      await deployEnvToRemote(brainDir, 'odd', { keys: ['GOOGLE_API_KEY'], projectPath: brainDir });
      expect(fs.existsSync(path.join(home, 'pwned'))).toBe(false);
      expect(fs.existsSync(path.join(home, 'pwned2'))).toBe(false);
      expect(fs.readdirSync(home).some((f) => f.startsWith('odd'))).toBe(true);
    } finally {
      remote.exec = null;
      fs.rmSync(home, { recursive: true, force: true });
    }
  });
});
