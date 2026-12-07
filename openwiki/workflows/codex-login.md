---
title: Codex ChatGPT login sharing
description: Explain how Auth adopts, refreshes, and projects a file-backed Codex ChatGPT login across granted mesh nodes.
type: guide
tags: [auth, codex, chatgpt, mesh]
---

# Codex ChatGPT login sharing

After native `codex login`, Auth can share the file-backed ChatGPT login as the encrypted secret `codex_auth_json`. The mesh leader is the distribution point, and nodes obtain the value through their [secret grants](secrets-sync.md). Both `total-recall auth secret codex-login` and `total-recall auth agent codex-login` invoke the same implementation. [CLI dispatch](../../cli.mjs) · [Codex CLI](../../src/cli-codex-login.mjs) · [Sync implementation](../../src/secrets-sync.mjs)

| Subcommand | Behavior |
| --- | --- |
| `status [--nodes] [--json]` | Compare each local home with the store. `--nodes` requests each listed mesh node's local status and includes per-node errors. Status includes fingerprints and dates when available. |
| `adopt [--yes] [--force]` | Read the primary home's `auth.json` and preview adoption. `--yes` applies it. `--force` permits an otherwise refused replacement of the stored login. The incoming file must still be a ChatGPT login with an account ID for the store to accept it. |
| `homes`, `home-add <dir>`, `home-remove <dir>` | List the primary home and node-local registered extras, or change the extra list. Registration uses an absolute path with an existing parent. Removing an extra home only unregisters it. |
| `sync` | Refresh the leader's stored login if due, then reconcile this node's homes with its Auth store. The regular mesh sync distributes granted values to followers. |
| `refresh [--force]` | On the leader, attempt the refresh when due, or request an immediate attempt with `--force`. A concurrent stored login change can cause a forced attempt to skip. |
| `accept [--force] --json` | Receive the login over stdin for adoption or write-back. An empty store accepts its first valid login. An occupied store accepts a strictly newer login for the same account by default. |

[CLI actions](../../src/cli-codex-login.mjs) · [Store acceptance and status](../../src/secrets-sync.mjs)

## Reconciliation

The primary home is `CODEX_HOME` or `~/.codex`. Projection honors the top-level `cli_auth_credentials_store` in each home's `config.toml`, with `file` as the default. A file-backed home receives the stored login when its file is missing or older for the same account. Matching logins stay in place. A newer same-account home is a write-back candidate, ordered by `last_refresh`. Different accounts, unreadable or non-ChatGPT files, unordered refreshes and non-file storage are left in place. Writes replace `auth.json` atomically using mode `0600`. [File handling and ordering](../../src/codex-login.mjs) · [Projection](../../src/secrets-sync.mjs)

Follower write-back sends the candidate on stdin through the mesh command runner. If the leader accepts it, the follower syncs its grants and compares the returned copy. A catch-up failure is reported even if the leader has already accepted the write. Per-home projection records are local and use fingerprints in place of token values. [Mesh write-back and audit](../../src/secrets-sync.mjs) · [Sync tests](../../test/codex-login-sync.spec.mjs)

## Refresh

The manifest schedules `secret codex-login sync` per node at `*/30 * * * *` with a `120000` ms timeout. Only the leader refreshes the stored login. Refresh is due at three days or less before access-token expiry, or when at least five days have passed since `last_refresh` if expiry is unavailable. A missing refresh date is due in the fallback path. The early refresh gives followers time to receive the new copy before a local Codex process attempts to use the shared refresh token. Refresh and acceptance share the `<secrets.enc path>.codex.lock` lock. [Manifest](../../plugin.json) · [Refresh and lock](../../src/secrets-sync.mjs) · [Refresh timing](../../src/codex-login.mjs)

The Auth refresh request uses a 45-second timeout and resolves the endpoint from `CODEX_REFRESH_TOKEN_URL_OVERRIDE`, stored OAuth issuer provenance, or `https://auth.openai.com/oauth/token`. It preserves fields omitted by the provider and records the new `last_refresh`. A permanent rejection or expired, reused or invalidated refresh token triggers an operator alert and keeps the stored copy. A failed network request reports a retryable failure. [Refresh implementation](../../src/codex-login.mjs) · [Failure handling](../../src/secrets-sync.mjs) · [File and refresh tests](../../test/codex-login.spec.mjs)
