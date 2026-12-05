---
title: Paired Devices and Device Keys
description: How Auth pairs a device with a short-lived code, issues it a scoped access key and records it as an SSSS device document.
type: architecture
tags: [devices, pairing, access-keys, ssss]
---

# Paired Devices and Device Keys

Source: [src/devices.mjs](../../src/devices.mjs), [src/routes/devices.mjs](../../src/routes/devices.mjs), [src/device.registry.json](../../src/device.registry.json), [src/access-keys.mjs](../../src/access-keys.mjs), [src/server-auth.mjs](../../src/server-auth.mjs), test [test/device-routes.spec.mjs](../../test/device-routes.spec.mjs). The router is exported from the plugin as `devices-router` ([plugin.json](../../plugin.json)) and mounted by `createAuthRouter` in [src/routes/auth.mjs](../../src/routes/auth.mjs).

## Pairing flow

1. `POST /api/devices/pair/start` requires `keys:write` and a non-local dashboard session. It returns a one-time `code` (32 random bytes, base64url) and `expires_at`. Only the SHA-256 digest is stored (state `config/device-pairing`). Codes live 120 s and at most 32 may be pending; beyond that the route returns 429.
2. `POST /api/devices/pair/claim` is unauthenticated and rate limited to 10 claims per minute. The body carries `code` and `device` (`name` up to 128 chars, `platform` up to 64, `kind` one of `phone`, `tablet`, `desktop`, `display`, `watch`; control characters and anything containing an access token are rejected). A valid code is consumed, a device id `device-<uuid>` is created, and a device key is issued. The response (HTTP 201) is `{ device_id, key, scopes }`; the token appears only here. If recording the device fails the key is revoked and the claim stays consumed.
3. `GET /api/devices` (`devices:read`, not a local pass-through credential) lists devices. A device is `active` only if its record is active and its key still exists, belongs to that device and is valid; `last_seen` takes the later of the record and the key's `last_used_at`; `config_write` reflects the `config:write` scope.
4. `PATCH /api/devices/:id` (`devices:write`, dashboard session) takes `{ config_write: boolean }` and adds or removes `config:write` on the device's key.
5. `DELETE /api/devices/:id` (`devices:write`) revokes the key and marks the record revoked.

## Device key scopes

`DEVICE_KEY_SCOPES`: `chat:*`, `files:read`, `files:write`, `jobs:*`, `plugins:run`, `models:read`, `config:read`, `health:read`. The known scope list also gained `files:write`, `jobs:read`, `jobs:write`, `plugins:run`, `devices:read`, `devices:write`. Keys carry `device_id` when issued with `issueDeviceKey`.

## Authentication of a device key

In `requireAuth` ([src/server-auth.mjs](../../src/server-auth.mjs)), a bearer key with a `device_id` is accepted only if the device record is active (`devices.seen`, which also refreshes `last_seen` at most once a minute), the key lookup still matches, and its usage was recorded. Otherwise the response is 401 `Invalid device key`, or 503 when device state is unavailable. `req.auth.device_id` is set for verified device requests.

Usage logging redacts any `tr_...` access token that appears in a request path (`usagePath` in [src/access-keys.mjs](../../src/access-keys.mjs)); `revokeKey` on an already revoked key is a no-op.

## Storage

Each device is the SSSS document `system/devices/<id>.md` in the brain's `memory-vault`, written through the host's plugin document store (`loadDocumentStore` in [src/ssss-store.mjs](../../src/ssss-store.mjs)) under the `device` registry. Required fields are `type`, `title`, `description`, `timestamp`, `id`, `kind`, `platform`, `key_id`, `paired_at`, `status` (`active` or `revoked`); optional `last_seen`, `scopes`, `revoked_at`. The key value never appears in the document.

Related: [Auth Plugin Architecture](auth-plugin.md).
