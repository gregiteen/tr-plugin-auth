---
title: Secrets sync
description: Explain how Auth distributes individual secrets by mesh grant and projects tool logins on each node.
type: guide
tags: [auth, secrets, mesh, synchronization]
---

# Secrets sync

`TR_SECRETS_SYNC_MODE` accepts `mesh-identity`, which is also the default. A follower uses the leader's reported port when available. The fallback is `TR_SERVER_PORT`, `PORT` or `3000`, and the sync checks that the leader address is in the Tailscale CGNAT range. The leader authorizes the peer from the transport's mesh identity. Membership alone does not grant secret access. [Sync implementation](../../src/secrets-sync.mjs) · [Identity middleware](../../src/mesh-secrets.mjs) · [Routes](../../src/routes/secrets.mjs)

1. `GET /api/secrets/mesh` returns only names the peer may read. A `repo:<name>` grant expands to credentials whose metadata lists that repository in `repos`.
2. `GET /api/secrets/mesh/:key` checks the grant again and returns that key's value as JSON. Sync uses HTTP over the mesh, an individual request timeout of 10 seconds and up to eight simultaneous value requests.
3. After the list and every read succeed, the follower merges values into its encrypted store using its own master password. An unavailable leader or failed value fetch leaves the store in place.
4. A successful sync removes missing grants only for keys tracked in `mesh_synced` because sync created them. Pre-existing local keys are not deleted when a grant disappears. `mesh_granted` records the keys in the successful fetch.

[Grant handlers](../../src/mesh-secrets.mjs) · [Sync and audit](../../src/secrets-sync.mjs) · [Grant regressions](../../test/secrets-sync-grants.spec.mjs)

## Local login projection

The sync loop runs tool projection after the follower's grant sync attempt, including when the leader cannot be reached. The GitHub projection uses `github_token` or `GITHUB_TOKEN`, compares the stored and native login, and can preserve a different local login. Use `total-recall auth secret gh-login status` for comparison. Codex uses `codex_auth_json` and a separate [login workflow](codex-login.md) for comparing and refreshing ChatGPT logins. [Projection and sync loop](../../src/secrets-sync.mjs) · [GitHub projection](../../src/login-projections.mjs) · [Secrets CLI](../../src/cli-secret.mjs)

See [encrypted credential storage](../architecture/secrets-management.md) for the local store and [provider key health](key-health.md) for maintenance of leader-owned and follower-owned keys.
