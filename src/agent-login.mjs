/**
 * Agent CLI sign-in, as an auth-plugin capability.
 *
 * Some agent CLIs authenticate on their own terminal — Antigravity (`agy`) prints a Google consent
 * URL and then blocks reading the authorization code. There was no way to do that through the auth
 * plugin, so it was being hand-rolled beside it and the code ended up nowhere.
 *
 * The pty lives in scripts/agent-login-pty.py, owned by this plugin, because Node has no built-in
 * pty and this plugin carries no pty library. This module is the plugin-facing surface: it resolves
 * the agent, runs the helper, relays its events, and reports a result the CLI can act on.
 *
 * It never claims success from the transcript alone — the helper re-runs the CLI's own login probe
 * and reports `ok` only when the session actually exists.
 */

import { spawn, execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HELPER = path.join(HERE, '..', 'scripts', 'agent-login-pty.py');

/** Only the facts that differ between CLIs are declared. */
export const AGENT_LOGIN_PROFILES = {
  agy: {
    binary: 'agy',
    consentHost: 'accounts.google.com',
    loginArgs: ['login', '--no-browser'],
    probeArgs: 'login --status',
    signedOutPattern: 'not signed in|please sign in',
    keychainSensitiveOnSsh: true,
    signIn: 'Run `agy login --no-browser` (or `agy login`), open the URL it prints, and approve with the Google account the agent should use.',
  },
};

function defaultExec(cmd, args, { env = process.env, timeoutMs = 15_000 } = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: timeoutMs, env }, (error, stdout, stderr) => {
      resolve({ ok: !error, code: error?.code ?? 0, stdout: String(stdout || ''), stderr: String(stderr || '') });
    });
  });
}

/**
 * Probe whether an agent CLI is authenticated on this host without printing credentials.
 * Distinguishes macOS headless SSH Apple Keychain lockouts (`keyring_locked`) from true sign-out.
 */
export async function probeAgentAuth(agent, { env = process.env, run = defaultExec, platform = process.platform, home = os.homedir() } = {}) {
  const id = String(agent || '').trim().toLowerCase();
  const profile = agentLoginProfile(id);
  const probeCmd = profile
    ? { binary: profile.binary, args: String(profile.probeArgs || 'login --status').split(/\s+/).filter(Boolean), pattern: new RegExp(profile.signedOutPattern || 'not signed in', 'i') }
    : id === 'codex'
      ? { binary: 'codex', args: ['login', 'status'], pattern: /not logged in|please sign in/i }
      : id === 'claude'
        ? { binary: 'claude', args: ['auth', 'status'], pattern: /not logged in|unauthenticated/i }
        : null;
  if (!probeCmd) return { ok: true, agent: id, status: 'unprobed' };

  const res = await run(probeCmd.binary, probeCmd.args, { env, timeoutMs: 15_000 });
  if (res.code === 'ENOENT') return { ok: false, agent: id, status: 'missing_binary' };
  const output = `${res.stdout}\n${res.stderr}`.trim();
  const signedOut = probeCmd.pattern.test(output);
  if (res.ok && !signedOut) return { ok: true, agent: id, status: 'authenticated' };

  const isSshDarwin = platform === 'darwin' && Boolean(env.SSH_CONNECTION || env.SSH_TTY);
  if (profile?.keychainSensitiveOnSsh && isSshDarwin) {
    const hasDesktopArtifacts = [
      path.join(home, '.gemini', 'antigravity-cli', 'antigravity-oauth-token'),
      path.join(home, '.gemini', 'antigravity-cli', 'jetski-standalone-oauth-token'),
      path.join(home, '.gemini', 'antigravity', 'user_settings.pb'),
    ].some((p) => fs.existsSync(p));
    if (hasDesktopArtifacts) {
      return {
        ok: false,
        agent: id,
        status: 'keyring_locked',
        hint: 'macOS Apple Keychain blocks headless SSH reads for agy; run in a local desktop session or route headless agy jobs to Linux Cloud.',
      };
    }
  }
  return { ok: false, agent: id, status: 'needs_auth', hint: profile?.signIn };
}

/**
 * Redacted pre-dispatch continuity check for a harness on this node:
 * 1. CLI auth probe (including macOS SSH keyring_locked detection)
 * 2. Master password carrier permissions (~/.agent/tr.env 0600)
 * 3. Thin-client connection token / Cloud Total Recall server reachability
 * 4. Codex home sync state (when harness === 'codex')
 */
export async function verifyHarnessContinuity({
  harness = 'agy',
  brainDir,
  env = process.env,
  fetchImpl = fetch,
  run = defaultExec,
  platform = process.platform,
  home = os.homedir(),
  codexStatusFn,
} = {}) {
  const id = String(harness || '').trim().toLowerCase();
  const issues = [];

  const auth = await probeAgentAuth(id, { env, run, platform, home });
  if (!auth.ok) issues.push(`auth:${auth.status}`);

  const carrierPath = path.join(home, '.agent', 'tr.env');
  let carrier = { path: carrierPath, present: false, mode_ok: false };
  try {
    const st = fs.statSync(carrierPath);
    const mode = st.mode & 0o777;
    const modeOk = platform === 'win32' || (mode & 0o077) === 0;
    carrier = { path: carrierPath, present: true, mode: `0${mode.toString(8)}`, mode_ok: modeOk };
    if (!modeOk) issues.push(`carrier:insecure_mode_${carrier.mode}`);
  } catch {
    carrier = { path: carrierPath, present: false, mode_ok: false };
  }

  let remoteUrl = String(env.TR_REMOTE_URL || env.TOTAL_RECALL_URL || '').trim();
  let tokenPresent = Boolean(String(env.TOTAL_RECALL_TOKEN || '').trim());
  const connPath = path.join(home, '.agent', 'skills', 'total-recall', 'config', 'connection.json');
  if (!remoteUrl || !tokenPresent) {
    try {
      const conn = JSON.parse(fs.readFileSync(connPath, 'utf8'));
      if (!remoteUrl && conn?.url) remoteUrl = String(conn.url).trim();
      if (!tokenPresent && conn?.token) tokenPresent = true;
    } catch { /* no connection.json */ }
  }
  const thinClient = { remote_url: remoteUrl || null, token_present: tokenPresent, reachable: null };
  if (remoteUrl) {
    try {
      const res = await fetchImpl(`${remoteUrl.replace(/\/+$/, '')}/health`, { signal: AbortSignal.timeout(5_000) });
      thinClient.reachable = res.ok;
      if (!res.ok) issues.push(`thin_client:http_${res.status}`);
    } catch {
      thinClient.reachable = false;
      issues.push('thin_client:unreachable');
    }
  }

  let codex = null;
  if (id === 'codex') {
    const getCodexStatus = codexStatusFn || (async () => {
      const { codexLoginStatus } = await import('./secrets-sync.mjs');
      return codexLoginStatus({ dir: brainDir, env });
    });
    try {
      const st = await getCodexStatus();
      const staleHomes = (st.homes || []).filter((h) => !['same'].includes(h.state)).map((h) => ({ home: h.home, state: h.state }));
      codex = { store_present: Boolean(st.store), stale_homes: staleHomes };
      if (staleHomes.length) issues.push(`codex:stale_homes_${staleHomes.length}`);
    } catch (err) {
      codex = { error: err.message };
      issues.push('codex:status_failed');
    }
  }

  return {
    ok: issues.length === 0,
    harness: id,
    auth,
    carrier,
    thin_client: thinClient,
    ...(codex ? { codex } : {}),
    issues,
  };
}

export function agentLoginProfile(agent) {
  return AGENT_LOGIN_PROFILES[String(agent || '').trim().toLowerCase()];
}

/**
 * @param {object} options
 * @param {string} options.agent
 * @param {string} [options.code]      authorization code if already in hand
 * @param {string} [options.codeFile]  path polled for the code (unattended flows)
 * @param {string} [options.urlFile]   where to write the consent URL
 * @param {number} [options.timeoutMs]
 * @param {(event: object) => void} [options.onEvent]
 */
export async function loginAgent({ agent, code, codeFile, urlFile, timeoutMs = 900_000, onEvent = () => {} }) {
  const profile = agentLoginProfile(agent);
  if (!profile) {
    return {
      ok: false,
      agent,
      error: `No sign-in flow is defined for '${agent}'. Known agents: ${Object.keys(AGENT_LOGIN_PROFILES).join(', ') || '(none)'}.`,
    };
  }

  return new Promise((resolve) => {
    const args = [
      HELPER,
      '--agent', agent,
      '--binary', profile.binary,
      '--consent-host', profile.consentHost,
      '--probe-args', profile.probeArgs,
      '--signed-out-pattern', profile.signedOutPattern,
      '--timeout', String(Math.floor(timeoutMs / 1000)),
    ];
    if (Array.isArray(profile.loginArgs) && profile.loginArgs.length) {
      args.push('--login-args', profile.loginArgs.join(' '));
    }
    if (code) args.push('--code', code);
    if (codeFile) args.push('--code-file', codeFile);
    if (urlFile) args.push('--url-file', urlFile);

    const child = spawn('python3', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let buffer = '';
    let url = '';
    let sawDone = false;
    let probe = null;
    let helperError = '';

    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (!line.trim()) continue;
        let event;
        try {
          event = JSON.parse(line);
        } catch {
          continue;
        }
        onEvent(event);
        if (event.event === 'url') url = event.url || url;
        if (event.event === 'probe') probe = event.probe || probe;
        if (event.event === 'already_signed_in') probe = event.probe || probe;
        if (event.event === 'done') {
          sawDone = true;
          resolve({
            ok: Boolean(event.ok),
            agent,
            url,
            probe,
            alreadySignedIn: Boolean(probe && probe.signed_in),
            reason: event.reason,
            hint: event.ok ? undefined : profile.signIn,
          });
        }
      }
    });

    child.stderr.on('data', (chunk) => { helperError += chunk.toString(); });

    child.on('error', (error) => {
      resolve({ ok: false, agent, error: `Could not start the sign-in helper: ${error.message}` });
    });

    child.on('close', (code_) => {
      if (sawDone) return;
      resolve({
        ok: false,
        agent,
        url,
        probe,
        error: helperError.trim() || `The sign-in helper exited (${code_}) without reporting a result.`,
        hint: profile.signIn,
      });
    });
  });
}
