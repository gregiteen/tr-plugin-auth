---
title: Auth Plugin Architecture
description: Components of the Auth & Secrets plugin (plugin id auth, version 1.3.11): encrypted store, Google OAuth, passkeys, agent login, access keys, devices and mesh sync.
type: architecture
tags: [authentication, security, plugin, secrets]
---

# Auth Plugin Architecture

Auth & Secrets (`id: auth`, version 1.3.11 in [plugin.json](../../plugin.json)) owns encrypted credentials, repository bindings, dashboard sign-in and access across brains and machines. Its CLI is `total-recall auth <subcommand>` ([cli.mjs](../../cli.mjs)); subcommands declared in the manifest: `status`, `audit`, `rotate`, `passkey`, `google`, `probe`, `session`, `agent`, `secret` (host timeout 600000 ms), `password`, `key`.

## Encrypted store

Secrets live in one encrypted store per brain, using AES-256-GCM with a scrypt-derived key (`N=2^16, r=8, p=1`) and an in-process derived-key cache that `TR_SECRETS_KEY_CACHE=0` disables ([src/crypto.mjs](../../src/crypto.mjs)). A plaintext store is refused. The unlock order and typed failures are in [Store Unlock and Typed Failures](../concepts/store-unlock-and-failures.md). Metadata per key (provider, bindings, `bound_origin`, `key_last_valid_at`, rotation settings) is kept next to the values and never contains them ([src/secrets-store.mjs](../../src/secrets-store.mjs)). `bound_origin` must be an explicit http(s) origin without userinfo ([src/credential-origin.mjs](../../src/credential-origin.mjs)).

Configuration values are stored secrets, not process environment variables. The manifest lists `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, `COLLAB_SESSION_SECRET`, `GOOGLE_REDIRECT_URI` and `GOOGLE_ALLOWED_EMAILS` (all optional) in its `secrets` block.

## Google OAuth

[src/google-oauth.mjs](../../src/google-oauth.mjs) reads its configuration from the store. It requires a non-empty client id and secret, a `GOOGLE_REDIRECT_URI` that is `https` (or `http` on `localhost`, `127.0.0.1`, `[::1]`) with no userinfo, query or fragment and the path `/auth/google/callback`, a non-empty `GOOGLE_ALLOWED_EMAILS` list of valid addresses, and scopes (`GOOGLE_SCOPES`, default `openid email profile`) that include `openid` and `email`. Account tokens are kept in the encrypted store under `google_oauth_accounts`; lifecycle metadata (status, expiry, scopes, `can_refresh`) goes to `config/google-oauth-metadata.json` with no secret values, and each commit is audited before and after. The sign-in runbook ([docs/AUTH_SIGN_IN_RUNBOOK.md](../../docs/AUTH_SIGN_IN_RUNBOOK.md)) documents the callback requirements: registered exact URI, one-use browser-bound state, S256 PKCE and a verified allowlisted email.

## Passkeys and dashboard sessions

WebAuthn passkeys are handled in [src/webauthn-store.mjs](../../src/webauthn-store.mjs); `total-recall auth passkey` manages them and `auth status` reports their count. Dashboard password and session signing use [src/session-credentials.mjs](../../src/session-credentials.mjs) and [src/server-auth.mjs](../../src/server-auth.mjs); `auth password set --stdin [--force-reset]` sets the dashboard password.

## Agent login

[src/agent-login.mjs](../../src/agent-login.mjs) declares one profile, `agy` (Antigravity; consent host `accounts.google.com`), driven through a pty helper (`scripts/agent-login-pty.py`), with a 900000 ms default timeout; it reports `ok` only after the CLI's own login probe passes. Usage: `total-recall auth agent list|login <agent> [--code <code>] [--code-file <path>] [--url-file <path>] [--json]`. Since 1.3.11, `auth agent codex-login …` is also accepted and runs the Codex mesh credential commands ([Codex ChatGPT Login Sync](../workflows/codex-login.md)).

## Access keys and devices

Scoped tokens (`tr_…`) are issued by `auth key` and [src/access-keys.mjs](../../src/access-keys.mjs). Paired devices get a key with a fixed scope set and an SSSS record; see [Paired Devices and Device Keys](devices.md).

## Mesh sync and scheduled work

Followers pull granted secrets from the leader and project GitHub and Codex logins: [Secrets Sync Workflow](../workflows/secrets-sync.md), [Codex ChatGPT Login Sync](../workflows/codex-login.md). Nightly key checks, dead-key removal and auto-rotation run as manifest tasks: [Key Health and Scheduled Rotation](../workflows/key-health-and-rotation.md).

## Removed: background Research integration

Auth no longer has a background Research integration. `src/secret-integration-research.mjs` and its test were deleted, its export `secret-integration-research` was dropped from the manifest, and the thin hooks in `src/fact-seeker.mjs`, `src/research-gate.mjs` and `src/research-queue.mjs` were removed (commit 94c2821).

## Error handling

Failure modes surface explicitly: invalid or missing OAuth configuration throws with the setting to fix; store failures are typed `AuthStoreError`s; device routes answer 4xx for caller errors and a generic 503 `Device operation could not be completed` otherwise, logging only the action name.
