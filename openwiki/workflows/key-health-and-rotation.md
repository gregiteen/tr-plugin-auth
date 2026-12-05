---
title: Key Health and Scheduled Rotation
description: The nightly live key checks that remove provider-rejected keys, and the scheduled auto-rotation of overdue keys.
type: guide
tags: [secrets, key-health, rotation, scheduled-tasks, alerts]
---

# Key Health and Scheduled Rotation

Auth declares three per-node scheduled tasks in [plugin.json](../../plugin.json) (`tasks`). The `secret` command has a 600000 ms (10 minute) host timeout because a full account sync probes every key.

| Task | Schedule | Command | Timeout |
| --- | --- | --- | --- |
| Live-test every stored key, remove rejected keys, alert | `40 2 * * *` | `secret account-sync --remove-dead` | 600000 ms |
| Rotate overdue keys marked `--auto-rotate` | `10 3 * * *` | `secret rotate-auto --due` | 600000 ms |
| Codex login sync | `*/30 * * * *` | `secret codex-login sync` | 120000 ms |

The last row is covered in [Codex ChatGPT Login Sync](codex-login.md). The plugin also declares an alert `dead-key` (severity `high`): "A stored key was rejected by its provider and removed, or left for the mesh leader".

## Dead-key removal

Source: [src/provider-account-sync.mjs](../../src/provider-account-sync.mjs), [src/cli-secret.mjs](../../src/cli-secret.mjs), tests [test/key-health.spec.mjs](../../test/key-health.spec.mjs).

- `runProbe` wraps a provider probe and records the HTTP statuses it saw. A key is `rejected` only when a 401 was seen. A 403, 429, 5xx or network failure leaves `key_valid` as `null` ("not a rejection"), so nothing is removed for inconclusive probes.
- `persistTracking` stores `key_last_valid_at` whenever a probe accepted the key (`key_valid === true`); the field is part of the secret metadata (`mergeSecretMeta` in [src/secrets-store.mjs](../../src/secrets-store.mjs)).
- `removeDeadKeys` removes a rejected key only if all of these hold, otherwise it is reported as `kept` with a reason:
  1. its value is not shared with another stored key;
  2. an earlier sync recorded that the probe accepted it (`key_last_valid_at`, `key_valid === true` or `tracking_status === 'ok'`), otherwise "never validated by its probe; it may not be a credential";
  3. a second probe in the same run also answers 401;
  4. this store owns it: the mesh leader owns every key it holds, while a follower leaves keys it received from the leader (`mesh_synced`) as `left_for_leader`.
- `--dry-run` prints what would be removed, left for the leader and kept, without deleting.
- `deadKeyAlert` builds one alert per run (names only, never values; severity `high` when anything was kept or left for the leader, else `info`), sent with `total-recall alerts send --source auth`. If the alert cannot be sent the command exits 1.

## Scheduled rotation

Source: `rotateDueKeys` and `rotationDueAlert` in [src/secrets-rotate.mjs](../../src/secrets-rotate.mjs); handler in [src/cli-secret.mjs](../../src/cli-secret.mjs) (`rotate-auto --due` without a key).

Every overdue key is reported. A key is rotated only when the operator marked it `--auto-rotate`, its rotation class needs no person (`self_generated`, or `provider_api` whose provider catalog entry has a key-creation API), and this store owns it (a follower does not rotate a key granted by the leader). Everything else is listed as needing a person, with its reason and console URL. Output lists rotated, failed and manual keys; one alert (`auth-rotation-due-<date>`) is sent when any key is due, severity `high` if any rotation failed. The command exits 1 if a rotation failed or the alert could not be sent.

Related: [Secrets Sync Workflow](secrets-sync.md).
