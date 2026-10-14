import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readAllStdinSync } from '../src/stdin.mjs';

const reader = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'stdin.mjs');
let dir;
beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stdin-spec-'));
  // The failing shape: a Node parent spawns a child that inherits a pipe and reads it.
  fs.writeFileSync(path.join(dir, 'child.mjs'), `import { readAllStdinSync } from ${JSON.stringify(pathToFileURL(reader).href)};\nprocess.stdout.write(JSON.stringify(readAllStdinSync()));\n`);
  fs.writeFileSync(path.join(dir, 'parent.cjs'), `const { spawnSync } = require('node:child_process');\nconst r = spawnSync(process.execPath, [${JSON.stringify(path.join(dir, 'child.mjs'))}], { stdio: ['inherit', 'pipe', 'pipe'] });\nprocess.stdout.write(r.stdout);\nprocess.stderr.write(r.stderr);\nprocess.exit(r.status ?? 1);\n`);
  fs.writeFileSync(path.join(dir, 'late.cjs'), "setTimeout(() => process.stdout.write('late-value'), 400);\n");
});
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

const node = JSON.stringify(process.execPath);
const pipeline = (producer) => spawnSync('sh', ['-c', `${producer} | ${node} ${JSON.stringify(path.join(dir, 'parent.cjs'))}`], { encoding: 'utf8' });

describe('readAllStdinSync', () => {
  it('waits for a producer that writes late instead of failing with EAGAIN', () => {
    const r = pipeline(`${node} ${JSON.stringify(path.join(dir, 'late.cjs'))}`);
    expect(r.stderr).not.toMatch(/EAGAIN/);
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toBe('late-value');
  });
  it('reads an immediate value and an empty input', () => {
    expect(JSON.parse(pipeline("printf 'now'").stdout)).toBe('now');
    expect(JSON.parse(pipeline('true').stdout)).toBe('');
  });
  it('refuses input larger than the cap', () => {
    const file = path.join(dir, 'big');
    fs.writeFileSync(file, 'x'.repeat(32));
    const fd = fs.openSync(file, 'r');
    try {
      expect(() => readAllStdinSync({ fd, maxBytes: 16 })).toThrow(/exceeds 16 bytes/);
    } finally {
      fs.closeSync(fd);
    }
  });
});
