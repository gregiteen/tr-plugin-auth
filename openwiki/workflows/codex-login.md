---
title: Codex ChatGPT Login Sync
description: How Auth keeps the Codex ChatGPT login (codex_auth_json) in step across mesh nodes, including leader refresh, write-back and the codex-login CLI.
type: guide
tags: [codex, mesh, secrets, login, sync]
---

# Codex ChatGPT Login Sync

Auth treats the Codex ChatGPT login (`<CODEX_HOME>/auth.json`) as one mesh credential stored under the key `codex_auth_json` (`CODEX_AUTH_KEY`). The mesh leader's store holds the single copy; every node writes it into the Codex homes it manages. Source: [src/codex-login.mjs](../../src/codex-login.mjs), [src/secrets-sync.mjs](../../src/secrets-sync.mjs), [src/cli-codex-login.mjs](../../src/cli-codex-login.mjs).

Codex refresh tokens are single use, so a node refreshing from a stale copy is signed out. For that reason the leader refreshes the stored copy days before any node would (comment at `src/codex-login.mjs:1-13`). No function in this path returns, prints or logs a token; results carry SHA-256 fingerprints (first 12 hex characters) only.

## CLI

The same implementation answers under two names ([cli.mjs](../../cli.mjs), `auth agent codex-login` delegates to `handleSecret`):

```
total-recall auth secret codex-login <status|adopt|sync|refresh|accept|homes|home-add|home-remove> [<dir>] [--yes] [--force] [--nodes] [--json]
total-recall auth agent  codex-login <status [--nodes]|adopt [--yes]|sync|refresh|homes|home-add <dir>|home-remove <dir>> [--json]
```

| Action | Behavior (source: [src/cli-codex-login.mjs](../../src/cli-codex-login.mjs), [src/secrets-sync.mjs](../../src/secrets-sync.mjs)) |
| --- | --- |
| `status` | Compares each Codex home on this machine with `codex_auth_json`; changes nothing. `--nodes` runs `codex-login status --json` on every mesh node through `execMeshCommand`. |
| `adopt` | Saves this machine's ChatGPT login as `codex_auth_json`. Prints a plan unless `--yes`. A follower sends it to the leader. `--force` replaces a login that is a different account, unordered or not ChatGPT. |
| `sync` | One scheduled pass: the leader refreshes when due, then every node projects the store copy into its homes and sends a newer local refresh to the leader. |
| `refresh` | Leader only; refreshes when due, or immediately with `--force`. A non-leader returns `state: not-leader`. |
| `accept` | Leader side of a write: reads the login from stdin and takes it only if strictly newer for the same account (or the store has none, or `--force`). |
| `homes` | Lists the Codex homes this node keeps signed in. |
| `home-add <dir>` / `home-remove <dir>` | Registers or forgets an extra Codex home in the store metadata (`codex_homes`). The path must be absolute and its parent directory must exist when adding. |

Exit code is 1 when the result has `ok: false` (`src/cli-codex-login.mjs:125`). An unknown option or a missing action prints the usage line and exits 1.

## Scheduled task

[plugin.json](../../plugin.json) declares a per-node task: command `secret codex-login sync`, schedule `*/30 * * * *`, timeout 120000 ms.

## How a login is classified

`parseCodexAuth` (`src/codex-login.mjs:49`) returns a mode:

- `chatgpt` when `tokens.refresh_token` and `tokens.access_token` exist and `auth_mode` is absent or `chatgpt`;
- `api-key` when `OPENAI_API_KEY` is present;
- `other` otherwise.

The login's generation is the fingerprint of its refresh token. `compareCodexLogins` compares only two ChatGPT logins of the same account: `same`, `a-newer` / `b-newer` by `last_refresh`, `different-account`, `not-chatgpt`, or `unordered` (equal times, different tokens).

## Projection into a Codex home

`projectCodexHome` returns one status per home:

| Status | Meaning |
| --- | --- |
| `no-login-stored` | The store holds no `codex_auth_json`. |
| `store-unusable` | The stored value is not a ChatGPT login with an account. |
| `keyring` | `config.toml` sets `cli_auth_credentials_store` to something other than `file` (default `file`); the home is left alone. |
| `written` | The store copy was written (no local login, or the store copy is newer). |
| `current` | Already in step. |
| `node-newer` | Codex refreshed here; the text is sent to the leader. |
| `diverged` | Different account, not ChatGPT, or unordered; left alone. |
| `failed` | `auth.json` could not be read or written. |

Writes follow Codex's own pattern: a `0600` temp file in the home, fsync, rename. When Auth runs as root the file and a newly created home take the owner of the directory above (`writeCodexAuthFile`).

`projectCodexLogins` (`src/secrets-sync.mjs:293`) first sends the newest `node-newer` login to the leader (`sendCodexLoginToLeader`: locally through `acceptCodexLogin` on the leader, otherwise by running `total-recall auth secret codex-login accept --json` on the leader with the login on stdin, then syncing back and verifying it round-trips). It then re-projects every home, records per-home status in the store metadata under `login_projections.codex`, audits `login_projection` / `login_written_back` / `login_write_back_refused`, and sends a `Codex login kept` operator alert (once per change) when a home is `diverged` or `keyring`.

## Leader refresh

`leaderRefreshDue` is true when a ChatGPT access token has 3 days or less left (`LEADER_REFRESH_BEFORE_EXPIRY_MS`); without a readable `exp` it is true when `last_refresh` is missing or at least 5 days old (`LEADER_REFRESH_AFTER_MS`). `refreshCodexAuth` posts a `refresh_token` grant to `https://auth.openai.com/oauth/token` (or the file's `oauth_provenance` issuer, or `CODEX_REFRESH_TOKEN_URL_OVERRIDE`) with a 45 s timeout and keeps every other field. A 401, a known permanent code (`refresh_token_expired`, `refresh_token_reused`, `refresh_token_invalidated`) or a 400 `invalid_grant` is permanent: Auth audits `login_refresh_failed` and alerts `Codex login needs a new sign-in`, telling the operator to sign in to Codex on one machine and run `total-recall auth secret codex-login adopt --yes`.

Store updates run under a file lock (`<secrets path>.codex.lock`, 55 s timeout) so compare-and-update and refresh cannot interleave.

Related: [Secrets Sync Workflow](secrets-sync.md), [Auth Plugin Architecture](../architecture/auth-plugin.md).
