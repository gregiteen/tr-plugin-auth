---
title: Auth plugin architecture
description: Describe the host integration and the distinct storage and request paths for sign-in and scoped credentials.
type: architecture
tags: [auth, architecture, webauthn, oauth]
---

# Auth plugin architecture

The Total Recall host loads Auth's CLI, runtime modules and UI from `plugin.json`. At the documented revision, `tr-plugin-auth` is version `1.3.11`, the SSSS dependency is `@gregiteen/ssss-cli` at `0.14.8`, and the development host is pinned to `total-recall-brain` at `3.52.20`. The manifest sets the `secret` CLI host timeout to `600000` ms. [Manifest](../../plugin.json) · [Package](../../package.json)

## Sign-in and session state

- `POST /auth/login` and `POST /auth/logout` manage the dashboard session. Browser setup at `POST /auth/setup` requires a local request and checks browser origin when present or cross-site fetch metadata is supplied. `POST /auth/change-password` requires a dashboard session. `total-recall auth password set --stdin` writes the bcrypt password hash and a new dashboard signing key through Auth. Dashboard, step-up and collaboration tokens use purpose-specific audiences. Collaboration uses its own signing key. [Auth router](../../src/routes/auth.mjs) · [Session credentials](../../src/session-credentials.mjs) · [CLI](../../cli.mjs)
- Google OAuth reads `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` and a non-empty `GOOGLE_ALLOWED_EMAILS` from the host Auth store. `GOOGLE_SCOPES` defaults to `openid email profile`. The callback URI must use the exact path `/auth/google/callback` and HTTPS. HTTP is allowed on `localhost`, `127.0.0.1` and `[::1]`. [OAuth owner](../../src/google-oauth.mjs) · [Host store selection](../../src/host-secrets-store.mjs)
- `GET /auth/google` starts a ten-minute, browser-cookie-bound attempt with one-use state and S256 PKCE. The callback verifies the returned account and checks its verified email against the current allowlist before issuing a dashboard cookie. Provider tokens are stored encrypted under `google_oauth_accounts` with separate connection metadata. Google access refresh and dashboard session expiry are independent. [OAuth owner](../../src/google-oauth.mjs) · [Auth router](../../src/routes/auth.mjs)
- WebAuthn registration uses `POST /api/webauthn/register/options` and `POST /api/webauthn/register/verify`. Both require an authenticated principal with `keys:write` or `config:write`. The selected brain's native Auth state holds public credential records. The challenge is in memory, single use, and expires after five minutes. Registration and assertions verify the challenge, origin and relying-party ID. Dashboard passkey login uses `POST /auth/passkey/options` and `POST /auth/passkey/verify`. [WebAuthn routes](../../src/routes/webauthn.mjs) · [Credential store](../../src/webauthn-store.mjs) · [Dashboard routes](../../src/routes/auth.mjs)

```mermaid
sequenceDiagram
    participant Browser
    participant Router as Auth router
    participant Authenticator
    participant State as Passkey state
    Browser->>Router: Request registration options
    Router-->>Browser: Return options with challenge
    Browser->>Authenticator: Create credential
    Authenticator-->>Browser: Return registration response
    Browser->>Router: Submit response for verification
    Router->>State: Store verified public credential and metadata
    Router-->>Browser: Confirm registration
```

## Scoped operator and integration access

Auth persists PAT and API-key hashes with metadata and applies scope, role, expiry and revocation checks to Bearer requests. Paired devices have a linked [device record](../concepts/device-pairing.md). Backend connection credentials use the separate [origin-bound token contract](../concepts/connection-tokens.md). [Access keys](../../src/access-keys.mjs) · [Request authentication](../../src/server-auth.mjs) · [Connection configuration](../../src/configuration.mjs)

The manifest binds Auth Home to `ui/home.js`. The portable Budget and key caps block declares the `secret` operation and describes `secret budget-check --json` and `secret provider-keys openrouter --json` without a `data` field. [Manifest](../../plugin.json) · [Auth Home](../../ui/home.js) · [Budget and key caps block](../../ui/chunks/budget-key-caps.md)

## Retired Research integration

Auth's background credential Research integration was removed. The manifest no longer exports `secret-integration-research`. Its former adapters `src/fact-seeker.mjs`, `src/research-gate.mjs` and `src/research-queue.mjs` were removed as well. Provider account sync still accepts `--use-ai` and contains a guarded import of the removed module. The failed import leaves unclassified keys on the existing missing-probe path. [Manifest](../../plugin.json) · [Account sync](../../src/provider-account-sync.mjs) · [Secrets CLI](../../src/cli-secret.mjs) · [Removal record](../../docs/projects/in-progress/AUTH_CARD/AUTH_CARD_ARCHITECTURE.md)

## Repository checks

The configured fast gate runs `total-recall code-quality plugin-check`, and the full gate runs `npm run test`. The package's test script runs Node tests before Vitest. Vitest's setup selects a disposable store and `CODEX_HOME` for the login projection tests. [Quality gate configuration](../../.agent/skills/code-quality/config.json) · [Package scripts](../../package.json) · [Test setup](../../test/setup.mjs)
