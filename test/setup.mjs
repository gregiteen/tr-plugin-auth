import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll } from 'vitest';
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'auth-owner-suite-'));
const names = ['AGENT_DIR', '_TR_TEST_AGENT_DIR', '_TR_TEST_BRAIN_DIR', 'TR_SECRETS_BRAIN', 'TR_PACKAGE_ROOT', 'CODEX_HOME'];
const saved = Object.fromEntries(names.map(key => [key, process.env[key]]));
const brain = path.join(fixture, 'skills', 'total-recall');
// The sync now writes Codex logins; no test may reach this machine's real ~/.codex.
Object.assign(process.env, { CODEX_HOME: path.join(fixture, 'codex-home'), AGENT_DIR: fixture, _TR_TEST_AGENT_DIR: fixture, _TR_TEST_BRAIN_DIR: brain, TR_SECRETS_BRAIN: brain, TR_PACKAGE_ROOT: fileURLToPath(new URL('../node_modules/total-recall-brain/', import.meta.url)) });
fs.mkdirSync(path.join(brain, 'plugins'), { recursive: true });
fs.symlinkSync(fileURLToPath(new URL('..', import.meta.url)), path.join(brain, 'plugins', 'auth'));
afterAll(() => {
  fs.rmSync(fixture, { recursive: true, force: true });
  for (const [key, value] of Object.entries(saved)) if (value === undefined) delete process.env[key]; else process.env[key] = value;
});
