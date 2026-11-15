import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CANARY = 'CANARY-deploy-custody-7f3a9c';
const PASSWORD_CANARY = 'PWCANARY-dash-51c2e8';
// Every ssh/scp call is recorded; the fake remote holds an existing .env.
const remote = { file: '', calls: [], fail: false, stderr: 'connection refused' };
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    spawnSync: (cmd, args, opts) => {
      remote.calls.push({ cmd, args, input: opts?.input });
      const command = args[args.length - 1];
      if (typeof command === 'string' && command.startsWith('cat ')) return { status: 0, stdout: remote.file, stderr: '' };
      if (remote.fail) return { status: 255, stdout: '', stderr: remote.stderr };
      if (opts?.input != null && typeof command === 'string' && command.includes('cat >')) remote.file = opts.input;
      return { status: 0, stdout: '', stderr: '' };
    },
  };
});

const { provisionDeployTarget, runRemoteWithStdin } = await import('../src/secrets-deploy-custody.mjs');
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
    remote.file = ''; remote.calls = []; remote.fail = false; remote.stderr = 'connection refused';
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
  });

  it('propagates a failed remote write as a fail-closed outcome', async () => {
    await setSecret(brainDir, 'GOOGLE_API_KEY', CANARY);
    remote.fail = true;
    remote.stderr = `leaked ${CANARY} from remote`;
    const r = await provisionDeployTarget(brainDir, target, { keys: ['GOOGLE_API_KEY'] });
    expect(r).toMatchObject({ ok: false, code: 'remote-write-failed' });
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
    const write = remote.calls.find((c) => c.input).args.at(-1);
    expect(write).toContain(`"$HOME"/'.agent/skills/total-recall/.env'.tr-tmp.$$`);
    expect(write).toContain(`mkdir -p "$HOME"/'.agent/skills/total-recall'`);
    expect(write).not.toContain('~');
    expect(write).not.toMatch(/TMP="[^$]/);

    // The registry path is unrestricted text, so quoting alone must neutralize it.
    addRemoteTarget(brainDir, { name: 'odd', host: 'example.invalid', remotePath: "/srv/a'b$(touch pwned)`id`", filename: '.env' });
    remote.calls = [];
    await deployEnvToRemote(brainDir, 'odd', { keys: ['GOOGLE_API_KEY'], projectPath: brainDir });
    const odd = remote.calls.find((c) => c.input).args.at(-1);
    expect(odd).toContain(`TMP='/srv/a'\\''b$(touch pwned)\`id\`/.env'.tr-tmp.$$`);
    const outsideQuotes = odd.split("'\\''").join('').replace(/'[^']*'/g, '');
    expect(outsideQuotes).not.toMatch(/\$\(|`|pwned/);
  });
});
