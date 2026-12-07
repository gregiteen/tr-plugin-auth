---
title: Paired device API
description: Describe the HTTP pairing contract, default Bearer scopes, device identity, and revocation.
type: reference
tags: [auth, device-pairing, bearer, ssss]
---

# Paired device API

The host-mounted Auth router serves device endpoints. With the host content-brain override active, the router resolves the serving brain for pairing state and access keys. [Auth router](../../src/routes/auth.mjs) · [Device router](../../src/routes/devices.mjs)

| Request | Authorization and result |
| --- | --- |
| `POST /api/devices/pair/start` | A signed-in dashboard session with `keys:write` receives `{ code, expires_at }`. The code lasts 120 seconds. The store allows up to 32 active codes. |
| `POST /api/devices/pair/claim` | Submit `{ code, device: { name, kind, platform } }`. The code authorizes a single claim. The endpoint limits attempts to 10 per 60 seconds and returns `201` with `{ device_id, key, scopes }`. |
| `GET /api/devices` | A credential with `devices:read` receives `{ devices }`, including effective status, last seen, and `config_write`. |
| `PATCH /api/devices/:id` | A signed-in dashboard session with `devices:write` submits `{ config_write: true }` or `{ config_write: false }`. The response includes the device ID as `id`, the new flag, and the key's scopes. |
| `DELETE /api/devices/:id` | A credential with `devices:write` revokes the linked key, then marks the record revoked. Success returns `{ id, revoked: true }`. |

The list and delete routes reject the unauthenticated local shortcut. A claim accepts `phone`, `tablet`, `desktop`, `display` or `watch` as the kind. The name and platform limits are 128 and 64 characters. The pairing store keeps a digest and expiry, consumes the code using version-checked state, and reveals the Bearer value after the device record is written. If enrollment fails, Auth attempts to revoke the issued key and keeps the code consumed. [Routes](../../src/routes/devices.mjs) · [Pairing store](../../src/devices.mjs)

## Scopes and identity

The issued key has `chat:*`, `files:read`, `files:write`, `jobs:*`, `plugins:run`, `models:read`, `config:read` and `health:read`. It has no default expiry. The dashboard toggle adds or removes `config:write` on that key. [Key policy](../../src/access-keys.mjs)

Auth verifies the linked active device and rechecks the current Bearer key before exposing `req.auth.device_id`. Ordinary PATs have no device ID. Device records are written on first Bearer use after pairing and then at most once per minute for last-seen updates. The list uses a newer access-key usage timestamp when one exists. Usage paths omit query strings and redact literal or percent-encoded access tokens. [Request authentication](../../src/server-auth.mjs) · [Device store](../../src/devices.mjs) · [Access keys](../../src/access-keys.mjs)

The serving brain stores tenant-private `device:record` documents at `memory-vault/system/devices/<id>.md`. They contain `key_id`, and revoked records include `revoked_at`. The key value appears only in the successful claim response. To check an emitted record, use `total-recall ssss validate --file <doc> --extension src/device.registry.json --json`. [Device registry](../../src/device.registry.json) · [Native document adapter](../../src/ssss-store.mjs) · [HTTP contract tests](../../test/device-routes.spec.mjs) · [Validation record](../../docs/projects/in-progress/AUTH_CARD/AUTH_CARD_PROJECT_TRACKER.md)
