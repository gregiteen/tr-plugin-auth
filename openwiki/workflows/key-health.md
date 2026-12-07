---
title: Provider key health and rotation
description: Explain Auth's scheduled credential checks, dead-key removal criteria, and overdue rotation.
type: guide
tags: [auth, provider-keys, rotation, automations]
---

# Provider key health and rotation

The manifest declares these per-node maintenance tasks with a `600000` ms timeout for each. [Task declarations](../../plugin.json)

| Cron | Command |
| --- | --- |
| `40 2 * * *` | `total-recall auth secret account-sync --remove-dead` |
| `10 3 * * *` | `total-recall auth secret rotate-auto --due` |

## Provider checks and removal

`total-recall auth secret account-sync [key]` uses the available provider probes. With no key it processes all set secrets. Tracked exemptions and credential classes without a usable provider probe can produce a result without contacting a provider. A probe's `key_valid: false` becomes a confirmed rejection only when the probe saw HTTP 401. A failed probe without a 401, such as a 403, 429, 5xx or network failure, leaves validity unknown. [Probe selection and tracking](../../src/provider-account-sync.mjs) · [Secrets CLI](../../src/cli-secret.mjs)

The all-key `--remove-dead` path considers only rejected results. Removal requires all of the following.

- The value's fingerprint is not shared with another set key.
- The metadata snapshot from before the sync has `key_last_valid_at`, `key_valid: true`, or `tracking_status: ok` for that key.
- A second check in the same run confirms the rejection.
- The store owns the key. The leader can remove its keys, while a follower leaves copies tracked in `mesh_synced` for the leader.

Confirmed removals, retained keys and keys left for the leader are summarized in one alert when any of those lists is populated. `--remove-dead --dry-run` suppresses deletion and that alert. The dry run still contacts providers and can update tracking metadata. [Removal and alert logic](../../src/provider-account-sync.mjs) · [Dry-run dispatch](../../src/cli-secret.mjs) · [Key health tests](../../test/key-health.spec.mjs)

`total-recall auth secret prune` is a read-only report of unbound, tracking-error and duplicate-value candidates. `total-recall auth secret fingerprint --stdin` or `--from-clipboard` reports a fingerprint and matching store key names. Both use the fingerprint exposed by inventory metadata, with compatibility for the older `fingerprint_full` field. [Prune report](../../src/secrets-prune.mjs) · [Fingerprint CLI](../../src/cli-secret.mjs) · [Inventory](../../src/secrets-store.mjs)

## Rotation

`total-recall auth secret rotation-due` lists overdue keys and `total-recall auth secret rotate-auto <key>` runs the supported recipe for a specific key. `rotate-auto --due` covers the whole overdue set. It rotates a key when the store owns it, it was marked `--auto-rotate`, and it is either self-generated or has a provider key creation recipe. The scheduled path enables environment export in the rotation recipe. The report and alert identify rotated, failed and manual cases. Failures or an alert-delivery error make the CLI exit unsuccessfully. [Rotation and alerts](../../src/secrets-rotate.mjs) · [CLI outcome handling](../../src/cli-secret.mjs)

After a rotation, `secret remote verify <target> --find-fingerprint <fp>` and `secret diff-env --find-fingerprint <fp>` find consumers of the old value. Once they have the replacement, `secret provider-keys <provider> --revoke <hash>` can revoke an old provider key that the store no longer holds. [Credential lifecycle skill](../../skills/auth/SKILL.md) · [Commands](../../src/cli-secret.mjs)
