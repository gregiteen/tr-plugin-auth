---
title: Secrets Sync Workflow
description: How mesh followers pull granted secrets from the leader's Auth store and project GitHub and Codex logins, as implemented in src/secrets-sync.mjs.
type: guide
tags: [secrets, synchronization, mesh, grants]
---

# Secrets Sync Workflow

Source: [src/secrets-sync.mjs](../../src/secrets-sync.mjs), [src/mesh-secrets.mjs](../../src/mesh-secrets.mjs), tests [test/secrets-sync.spec.mjs](../../test/secrets-sync.spec.mjs) and [test/secrets-sync-grants.spec.mjs](../../test/secrets-sync-grants.spec.mjs).

## Mode

`secretsSyncMode()` accepts only `mesh-identity`; any other `TR_SECRETS_SYNC_MODE` throws "Only explicit mesh identity grants are supported" (`src/secrets-sync.mjs:55`).

## Grant-based pull (`syncGrantedSecrets`)

1. The leader URL is built with `meshUrl`, which rejects any IP outside the Tailscale CGNAT range (`100.64.0.0/10`) and uses the leader's own port (fallback `TR_SERVER_PORT`, then `PORT`, then 3000). Route: `/api/secrets/mesh`.
2. `GET <base>` lists the keys this machine may read (10 s timeout). An unreachable leader fails with the address and cause and changes nothing.
3. Each granted key is fetched from `<base>/<key>`, 8 at a time (`FETCH_CONCURRENCY`).
4. Values are merged into this node's own encrypted store; the node keeps its own master password. The store is never replaced wholesale.
5. Revocation: only keys this sync created (tracked in the store metadata `mesh_synced`) are removed when no longer granted. A key the node held before it was granted is never deleted. Removal happens only after a successful list.
6. The store records `mesh_granted` and `mesh_synced` and audits `mesh_grant_sync` (actor `mesh-sync`).

## Login projection (`projectLogins`)

After each sync, `syncLoop()` calls `projectLogins()` even if the leader was unreachable, so the last synced token stays signed in. It does two things:

- **GitHub:** `projectGithubLogin` signs `gh` in from `github_token` (or `GITHUB_TOKEN`). The result is kept in store metadata `login_projections.gh`. When a rotated token replaces a machine's own `gh` login, or `gh` differs and the sync leaves it alone, Auth audits `login_projection` / `login_projection_kept` and sends one operator alert per token through `total-recall alerts send` (`--channels os --severity info --source auth`). Operator commands: `auth secret gh-login status|adopt|use-store` (see [src/cli-secret.mjs](../../src/cli-secret.mjs), [src/login-projections.mjs](../../src/login-projections.mjs)). `adopt` plans unless `--yes`, refuses a different GitHub account, and with `--revoke-old` ends the previous token only after the leader's `gh` uses the new one.
- **Codex:** `projectCodexLogins` writes `codex_auth_json` into each Codex home; a failure is logged and returned as `{ error }` without stopping GitHub projection. See [Codex ChatGPT Login Sync](codex-login.md).

## Leader-only helpers

`getSecretsChecksum()` hashes the encrypted store file (null if missing). Writes that must reach other nodes go to the leader: a follower cannot keep its own copy because the next grant sync would overwrite it.

Related: [Key Health and Scheduled Rotation](key-health-and-rotation.md), [Auth Plugin Architecture](../architecture/auth-plugin.md).
