/**
 * Tests for `auth agent login`.
 *
 * The gap this exists for: a sign-in that actually succeeded, where the CLI never printed the
 * success line the flow was waiting on, so it sat until timeout on a login that was already done.
 * Antigravity behaved that way. These tests drive a stateful stub agent — one that reports
 * signed-out until its code arrives, and then never says "Authentication successful" — so the only
 * thing that can complete the flow is polling the CLI's own probe.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HELPER = fileURLToPath(new URL('../scripts/agent-login-pty.py', import.meta.url));

/** A stub agent: signed out until a code is typed at it, and silent about succeeding. */
function stubAgent(dir) {
  const marker = path.join(dir, 'signed-in');
  const binary = path.join(dir, 'stubagent');
  fs.writeFileSync(binary, `#!/bin/sh
if [ "$1" = "models" ]; then
  if [ -f "${marker}" ]; then echo "gemini-4-argon-medium"; exit 0; fi
  echo "Please sign in to view available models."; exit 1
fi
echo "Open: https://accounts.google.com/o/oauth2/auth?client_id=x&state=stubstate"
read code
touch "${marker}"
sleep 3600
`, { mode: 0o755 });
  return { binary, marker };
}

function runHelper(args, { timeoutMs = 25_000 } = {}) {
  return new Promise((resolve) => {
    const child = spawn('python3', [HELPER, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    const events = [];
    let buffer = '';
    let stderr = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (!line.trim()) continue;
        try { events.push(JSON.parse(line)); } catch { /* ignore */ }
      }
    });
    child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, events, stderr });
    });
  });
}

test('an agent already signed in is reported without opening a consent screen', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentlogin-'));
  try {
    const { binary, marker } = stubAgent(dir);
    fs.writeFileSync(marker, '');   // already signed in
    const { code, events } = await runHelper([
      '--agent', 'stub', '--binary', binary,
      '--probe-args', 'models', '--signed-out-pattern', 'please sign in',
      '--timeout', '20',
    ]);
    assert.equal(code, 0);
    assert.ok(events.some(e => e.event === 'already_signed_in'), 'reported already signed in');
    const done = events.find(e => e.event === 'done');
    assert.equal(done.ok, true);
    // and crucially it did not announce a URL, i.e. no consent screen was opened
    assert.ok(!events.some(e => e.event === 'url'), 'no consent URL was emitted');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a sign-in that succeeds silently is completed by the probe, not by waiting out the timeout', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentlogin-'));
  try {
    const { binary } = stubAgent(dir);
    const codeFile = path.join(dir, 'code.txt');
    const urlFile = path.join(dir, 'url.txt');

    // Deliver the code shortly after the URL appears, the way the real flow does.
    const child = runHelper([
      '--agent', 'stub', '--binary', binary,
      '--probe-args', 'models', '--signed-out-pattern', 'please sign in',
      '--timeout', '120',            // long, so finishing early can only come from the probe
      '--url-file', urlFile, '--code-file', codeFile,
    ], { timeoutMs: 60_000 });
    const started = Date.now();
    setTimeout(() => fs.writeFileSync(codeFile, '4/0stub-code'), 3000);
    const { code, events } = await child;
    const elapsed = Date.now() - started;

    assert.ok(events.some(e => e.event === 'url'), 'a consent URL was emitted');
    assert.ok(events.some(e => e.event === 'code_delivered'), 'the code reached the agent');
    const done = events.find(e => e.event === 'done');
    assert.equal(done.ok, true, 'the flow reported success');
    // The stub never prints a success line, so this proves the probe completed it.
    assert.ok(elapsed < 45_000, `finished on the probe (${elapsed}ms) rather than the timeout`);
    assert.equal(code, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
