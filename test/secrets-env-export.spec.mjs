import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  mergeEnvManagedBlock,
  buildEnvProjection,
  exportEnvToProject,
  secretMatchesTarget,
  projectSlugFromPath,
} from '../src/secrets-env-export.mjs';
import { setSecret } from '../src/secrets-store.mjs';

vi.mock('./research-queue.mjs', () => ({
  enqueueResearch: vi.fn().mockResolvedValue({ id: 'mock-research-id' }),
  listResearch: vi.fn().mockResolvedValue([]),
  getResearch: vi.fn().mockResolvedValue(null),
  addToQueue: vi.fn().mockResolvedValue({ id: 'mock-queue-id' })
}));

vi.mock('./logger.mjs', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  }
}));

const BEGIN = '# BEGIN TOTAL-RECALL-SECRETS';
const END = '# END TOTAL-RECALL-SECRETS';

function tmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('mergeEnvManagedBlock', () => {
  it('writes managed block alone when file is empty', () => {
    const managed = `${BEGIN}\nFOO=bar\n${END}\n`;
    expect(mergeEnvManagedBlock('', managed)).toContain('FOO=bar');
    expect(mergeEnvManagedBlock('', managed)).toContain(BEGIN);
  });

  it('preserves non-TR lines outside the managed block', () => {
    const existing = `PORT=3000\nAPP_NAME=demo\nNODE_ENV=development\n`;
    const managed = `${BEGIN}\nOPENAI_API_KEY=sk-new\n${END}\n`;
    const out = mergeEnvManagedBlock(existing, managed);
    expect(out).toContain('PORT=3000');
    expect(out).toContain('APP_NAME=demo');
    expect(out).toContain('OPENAI_API_KEY=sk-new');
    expect(out.indexOf('PORT=3000')).toBeLessThan(out.indexOf(BEGIN));
  });

  it('replaces an existing TR block in place without wiping neighbors', () => {
    const existing = [
      'PORT=3000',
      '',
      BEGIN,
      'OPENAI_API_KEY=sk-old',
      END,
      '',
      'LOCAL_FLAG=1',
      '',
    ].join('\n');
    const managed = `${BEGIN}\nOPENAI_API_KEY=sk-rotated\nSTRIPE_SECRET_KEY=sk_live_x\n${END}\n`;
    const out = mergeEnvManagedBlock(existing, managed);
    expect(out).toContain('PORT=3000');
    expect(out).toContain('LOCAL_FLAG=1');
    expect(out).toContain('OPENAI_API_KEY=sk-rotated');
    expect(out).toContain('STRIPE_SECRET_KEY=sk_live_x');
    expect(out).not.toContain('sk-old');
    expect(out.split(BEGIN).length - 1).toBe(1);
  });

  it('removes a hand-managed copy of a key the block now defines', () => {
    const existing = 'PORT=3000\nSTRIPE_SECRET_KEY=sk_live_old\nexport DATABASE_URL="postgres://old"\nKEEP=1\n';
    const managed = `${BEGIN}\nSTRIPE_SECRET_KEY=sk_live_new\nDATABASE_URL=postgres://new\n${END}\n`;
    const out = mergeEnvManagedBlock(existing, managed);
    expect(out).not.toContain('sk_live_old');
    expect(out).not.toContain('postgres://old');
    expect(out.match(/^STRIPE_SECRET_KEY=/gm)).toHaveLength(1);
    expect(out).toContain('PORT=3000');
    expect(out).toContain('KEEP=1');
  });

  it('removes stale copies on both sides of an existing block', () => {
    const existing = ['A_KEY=old-before', BEGIN, 'A_KEY=old-block', END, 'A_KEY=old-after', 'OTHER=1', ''].join('\n');
    const out = mergeEnvManagedBlock(existing, `${BEGIN}\nA_KEY=new\n${END}\n`);
    expect(out.match(/^A_KEY=/gm)).toEqual(['A_KEY=']);
    expect(out).toContain('A_KEY=new');
    expect(out).toContain('OTHER=1');
  });

  it('keeps the previous block entries on a partial deploy', () => {
    const existing = ['PORT=3000', BEGIN, 'OPENAI_API_KEY=sk-keep', 'STRIPE_SECRET_KEY=sk_live_old', END, ''].join('\n');
    const out = mergeEnvManagedBlock(existing, `${BEGIN}\nSTRIPE_SECRET_KEY=sk_live_new\n${END}\n`, { partial: true });
    expect(out).toContain('OPENAI_API_KEY=sk-keep');
    expect(out).toContain('STRIPE_SECRET_KEY=sk_live_new');
    expect(out).not.toContain('sk_live_old');
    expect(out.split(BEGIN).length - 1).toBe(1);
    expect(out.indexOf('OPENAI_API_KEY')).toBeLessThan(out.indexOf(END));
  });

  it('drops the previous block entries on a full export', () => {
    const existing = [BEGIN, 'REMOVED_FROM_STORE=x', END, ''].join('\n');
    const out = mergeEnvManagedBlock(existing, `${BEGIN}\nKEPT=y\n${END}\n`);
    expect(out).not.toContain('REMOVED_FROM_STORE');
  });
});

describe('secretMatchesTarget / projectSlugFromPath', () => {
  it('matches by repo slug and unbound global', () => {
    expect(projectSlugFromPath('/Users/me/Github/my-app')).toBe('my-app');
    expect(
      secretMatchesTarget(
        { key: 'A', repos: ['my-app'] },
        { projectPath: '/tmp/my-app', projectSlug: 'my-app' },
      ),
    ).toBe(true);
    expect(
      secretMatchesTarget(
        { key: 'B', repos: [], scope: 'global' },
        { projectSlug: 'other', includeGlobal: true },
      ),
    ).toBe(true);
    expect(
      secretMatchesTarget(
        { key: 'C', repos: ['only-this'] },
        { projectSlug: 'other', includeGlobal: true },
      ),
    ).toBe(false);
  });
});

describe('exportEnvToProject', () => {
  let brain;
  let project;
  const prevPass = process.env.TR_SECRETS_PASSWORD;

  beforeEach(() => {
    brain = tmpDir('tr-export-brain-');
    project = tmpDir('tr-export-proj-');
    process.env.TR_SECRETS_PASSWORD = 'test-only-password-for-aes-gcm';
  });

  afterEach(() => {
    fs.rmSync(brain, { recursive: true, force: true });
    fs.rmSync(project, { recursive: true, force: true });
    if (prevPass === undefined) delete process.env.TR_SECRETS_PASSWORD;
    else process.env.TR_SECRETS_PASSWORD = prevPass;
  });

  it('merges secrets into existing .env and writes .env.example + gitignore', async () => {
    fs.writeFileSync(path.join(project, '.env'), 'PORT=9999\nKEEP_ME=yes\n', 'utf8');
    await setSecret(brain, 'OPENAI_API_KEY', 'sk-test-export-value-12345', {
      provider: 'openai',
      scope: 'global',
    });

    const r = await exportEnvToProject(brain, project, { example: true });
    expect(r.count).toBe(1);
    expect(r.merged).toBe(true);
    expect(r.keys).toContain('OPENAI_API_KEY');

    const body = fs.readFileSync(r.envPath, 'utf8');
    expect(body).toContain('PORT=9999');
    expect(body).toContain('KEEP_ME=yes');
    expect(body).toContain('OPENAI_API_KEY=sk-test-export-value-12345');
    expect(body).toContain(BEGIN);
    expect(body).toContain(END);

    expect(fs.existsSync(r.examplePath)).toBe(true);
    const example = fs.readFileSync(r.examplePath, 'utf8');
    expect(example).toContain('OPENAI_API_KEY=');
    expect(example).not.toContain('sk-test-export-value-12345');

    const gi = fs.readFileSync(path.join(project, '.gitignore'), 'utf8');
    expect(gi).toMatch(/^\.env$/m);
  });

  it('dry-run does not write', async () => {
    await setSecret(brain, 'FOO_API_KEY', 'value-long-enough-xx', { scope: 'global' });
    const r = await exportEnvToProject(brain, project, { dryRun: true });
    expect(r.dryRun).toBe(true);
    expect(r.count).toBe(1);
    expect(fs.existsSync(path.join(project, '.env'))).toBe(false);
  });

  it('replaceAll overwrites the whole file', async () => {
    fs.writeFileSync(path.join(project, '.env'), 'PORT=1\nLEGACY=keep?\n', 'utf8');
    await setSecret(brain, 'ONLY_KEY', 'only-value-long-enough', { scope: 'global' });
    await exportEnvToProject(brain, project, { replaceAll: true, example: false });
    const body = fs.readFileSync(path.join(project, '.env'), 'utf8');
    expect(body).toContain('ONLY_KEY=only-value-long-enough');
    expect(body).not.toContain('PORT=1');
    expect(body).not.toContain('LEGACY');
  });

  it('buildEnvProjection never returns META key', async () => {
    await setSecret(brain, 'X_TOKEN', 'token-value-long-enough', { scope: 'global' });
    const p = await buildEnvProjection(brain, { includeGlobal: true });
    expect(p.keys).not.toContain('__tr_secrets_meta');
    expect(p.body).not.toContain('__tr_secrets_meta');
  });
  it('matches a repo bound by trimmed name when the directory name has trailing whitespace', () => {
    expect(projectSlugFromPath('/tmp/Some Project ')).toBe('Some Project');
    expect(
      secretMatchesTarget({ key: 'K', repos: ['Some Project'] }, { projectPath: '/tmp/Some Project ' }),
    ).toBe(true);
  });

  // The shared plugin folder links each plugin to its owner checkout, and
  // export-env defaults its target to cwd. Running it from inside a plugin wrote
  // a plaintext .env of the whole store into 30 plugin repositories, which are
  // not applications and must never hold an application's secrets.
  describe('refuses the shared plugin folder as a secret-projection target', () => {
    let agentDir;
    let previousAgentDir;

    beforeEach(() => {
      previousAgentDir = process.env.AGENT_DIR;
      agentDir = tmpDir('tr-export-agent-');
      process.env.AGENT_DIR = agentDir;
    });

    afterEach(() => {
      if (previousAgentDir === undefined) delete process.env.AGENT_DIR;
      else process.env.AGENT_DIR = previousAgentDir;
    });

    it('refuses the plugins directory itself', async () => {
      const pluginsRoot = path.join(agentDir, 'skills', 'total-recall', 'plugins');
      fs.mkdirSync(pluginsRoot, { recursive: true });
      await expect(exportEnvToProject(brain, pluginsRoot, { dryRun: true })).rejects.toThrow(/shared plugin folder/);
    });

    it('refuses a plugin checkout reached through its shared symlink', async () => {
      const pluginsRoot = path.join(agentDir, 'skills', 'total-recall', 'plugins');
      fs.mkdirSync(pluginsRoot, { recursive: true });
      const owner = tmpDir('tr-export-owner-');
      fs.symlinkSync(owner, path.join(pluginsRoot, 'linked-plugin'));
      await expect(exportEnvToProject(brain, owner, { dryRun: true })).rejects.toThrow(/plugin checkout/);
    });

    it('still exports to an ordinary application repository', async () => {
      const pluginsRoot = path.join(agentDir, 'skills', 'total-recall', 'plugins');
      fs.mkdirSync(pluginsRoot, { recursive: true });
      await setSecret(brain, 'APP_ONLY_KEY', 'app-only-value-long-enough', { scope: 'global' });
      const r = await exportEnvToProject(brain, project, { dryRun: true });
      expect(r.count).toBeGreaterThan(0);
      expect(fs.existsSync(path.join(project, '.env'))).toBe(false);
    });
  });
});

describe('Auth-only media signing key projection', () => {
  it('denies global, repo-bound, wildcard and explicitly selected signer private keys', () => {
    const key = 'MEDIA_SPEECH_EDDIE_PRIVATE_KEY';
    for (const row of [{key,scope:'global',repos:[]},{key,scope:'project',repos:['eddie-os']},{key,scope:'global',repos:['*']}]) {
      for (const target of [{includeGlobal:true},{projectSlug:'eddie-os'},{keys:[key],rename:{[key]:'OTHER_KEY'}}]) {
        expect(secretMatchesTarget(row,target)).toBe(false);
      }
    }
    expect(secretMatchesTarget({key:'ELEVENLABS_API_KEY',repos:['eddie-os']},{projectSlug:'eddie-os'})).toBe(true);
  });
});
