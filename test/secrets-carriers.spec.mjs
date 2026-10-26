import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ambientCandidateFiles, findAmbientPasswordExports, removeAmbientPasswordExports, carrierPassword } from '../src/secrets-carriers.mjs';

describe('secrets carriers', () => {
  let root, home, etc, files;
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-carriers-'));
    home = path.join(root, 'home'); etc = path.join(root, 'etc');
    fs.mkdirSync(path.join(etc, 'profile.d'), { recursive: true }); fs.mkdirSync(home);
    fs.writeFileSync(path.join(home, '.bashrc'), 'alias ll=ls\nexport TR_SECRETS_PASSWORD="example-only"\nexport PATH=/x\n', { mode: 0o644 });
    fs.writeFileSync(path.join(etc, 'environment'), 'PATH=/usr/bin\nTR_SECRETS_PASSWORD=example-only\n');
    fs.writeFileSync(path.join(etc, 'profile.d', 'tr.sh'), '# nothing here\n');
    files = ambientCandidateFiles({ home, etc });
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('finds exports by file and line without returning values', () => {
    const found = findAmbientPasswordExports(files);
    expect(found).toEqual([
      { file: path.join(home, '.bashrc'), lines: [2] },
      { file: path.join(etc, 'environment'), lines: [2] },
    ]);
    expect(JSON.stringify(found)).not.toContain('example-only');
  });

  it('ignores the environment when asking the carriers', () => {
    let seen;
    carrierPassword({ TR_SECRETS_PASSWORD: 'from-env', HOME: home }, ({ env }) => { seen = env; return null; });
    expect(seen.TR_SECRETS_PASSWORD).toBeUndefined();
  });

  it('refuses to remove exports when no carrier holds the password, or holds another one', () => {
    const env = { TR_SECRETS_PASSWORD: 'example-only' };
    expect(() => removeAmbientPasswordExports({ files, env, resolve: () => null })).toThrow(/No owner-only carrier/);
    expect(() => removeAmbientPasswordExports({ files, env, resolve: () => 'different' })).toThrow(/different password/);
    expect(findAmbientPasswordExports(files)).toHaveLength(2);
  });

  it('removes only the export lines once the carrier matches, keeping file modes', () => {
    const r = removeAmbientPasswordExports({ files, env: { TR_SECRETS_PASSWORD: 'example-only' }, resolve: () => 'example-only' });
    expect(r.carrier).toBe('verified');
    expect(r.removed.map((row) => row.file)).toEqual([path.join(home, '.bashrc'), path.join(etc, 'environment')]);
    expect(fs.readFileSync(path.join(home, '.bashrc'), 'utf8')).toBe('alias ll=ls\nexport PATH=/x\n');
    expect(fs.readFileSync(path.join(etc, 'environment'), 'utf8')).toBe('PATH=/usr/bin\n');
    expect(fs.statSync(path.join(home, '.bashrc')).mode & 0o777).toBe(0o644);
    expect(findAmbientPasswordExports(files)).toEqual([]);
  });
});
