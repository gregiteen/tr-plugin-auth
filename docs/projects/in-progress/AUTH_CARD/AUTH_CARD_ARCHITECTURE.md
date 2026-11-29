# AUTH_CARD — Technical Architecture

> **Project Prefix**: `AUTH_CARD`
> **Kanban State**: 🏗️ In Progress
> **Author**: Antigravity
> **Date**: 2026-10-25
> **Audit Reference**: `docs/projects/in-progress/AUTH_CARD/AUTH_CARD_AUDIT.md`
> **PRD Reference**: `docs/projects/in-progress/AUTH_CARD/AUTH_CARD_PRD.md`

---

## 1. System Overview
`<tr-auth-card>` encapsulates authentication status and secret metadata management within a custom element. The component interacts with the backend strictly through the Total Recall host bridge (`this.host.run(action, args)`).

```mermaid
flowchart TD
  Host["Dashboard Host"] --> Card["tr-auth-card Custom Element"]
  Card --> ScreenRouter["Screen Router (Passkeys, Google, Secrets, Audit)"]
  ScreenRouter --> HostBridge["host.run('status' | 'audit' | 'secret')"]
  HostBridge --> AuthCLI["Auth Plugin CLI Runtime"]
  AuthCLI --> Enclave["Encrypted Secrets Enclave & Key Stores"]
  Enclave --> Response["Audit & Metadata Response"]
  Response --> SafeRenderer["Sanitized Renderer (Zero Plaintext Secrets)"]
  SafeRenderer --> ShadowDOM["Shadow DOM Presentation Layer"]
```

## 2. Design Tokens & Styling Architecture
The component implements an Emerald Enclave visual palette:

```css
:host {
  --face-bg: #031e17;
  --face-bg-subtle: #064e3b;
  --face-bg-surface: #02120e;
  --face-accent: #10b981;
  --face-accent-hover: #34d399;
  --face-accent-glow: rgba(16, 185, 129, 0.25);
  --face-border-subtle: rgba(16, 185, 129, 0.3);
  --face-text: #ecfdf5;
  --face-text-muted: #a7f3d0;
  --face-text-heading: #d1fae5;
  --face-ok: #059669;
  --face-warn: #d97706;
  --face-danger: #dc2626;
}
```

Host tokens `--text-primary` and `--border` override default face variables when present in the parent application context.

## 3. Screen Routing
- **Passkeys**: WebAuthn authenticator credentials and biometric registration state.
- **Google OAuth**: Google identity tokens, expiration timestamps, and manual sync controls.
- **Secrets Enclave**: Enclave seal status, total key count, and rotation horizon schedule.
- **Audit & Sessions**: Cryptographic baseline verification and active session telemetry.

## 4. Trust Boundaries & Invariants
- Zero plaintext secret values ever enter the DOM.
- Passwords and recovery keys are never accepted through component inputs.
- Failures clear operational status rows and display informative alerts.

## Auth CLI and runtime acceptance — 2026-11-05

Route CLI, authenticated routes and card actions to the single auth owner. Use the host store selector for shared credentials, native scoped operations for keys and session state, and the store's opaque ciphertext adapter. Keep WebAuthn challenge verification in the browser/server exchange. Accept secret input through the approved sensitive channel and pass back redacted status. An independent app integration must document its own actual dependency boundary before claiming a standalone brick.

Derive Google configuration and availability from the same host-store service and evaluate the current allowlist again when verified identity returns. Passkey registration and login use the selected dashboard brain's credential registry. Keep initial setup on its separate trusted loopback path and require the dashboard session type before password rotation.

## `gh` login projection — 2026-11-07

The store's meta keeps one record per node, `login_projections.gh`: the fingerprints of the store token and the `gh` token last looked at. It is never synced between nodes, and it holds fingerprints only. Each sync compares both tokens with that pair:

| `gh` token | Store token | Meaning | Action |
| --- | --- | --- | --- |
| same as store | any | in step | none |
| none | any | fresh machine | sign in |
| unchanged | changed | rotation | sign in, and report any local login it replaces |
| unchanged | unchanged | known difference | none, no network |
| changed or first look | any | someone else wrote it | check both tokens with GitHub |

The check uses `gh api --include user` with `GH_TOKEN` set for that child only, never argv. Rejected `gh` token: sign in. Unreachable or unclear: touch nothing, keep the record and look again next cycle. Rejected store token, different account or different scopes: leave it, record the pair, report once through the audit log, the daemon log and a desktop alert. Same account and scopes after a known local login: sign in, because nothing is lost and a temporary grant has ended cleanly after `gh auth refresh --remove-scopes`. Same account and scopes from an in-step login: keep it and report it, because a new token was asked for on purpose, usually to rotate.

`gh` runs without `GH_TOKEN` or `GITHUB_TOKEN` from the daemon's environment, because they outrank the stored login and would be read as the login.

`auth secret gh-login status|adopt|use-store` is the operator surface. `adopt` writes to the store that reaches the mesh: directly on the leader, and over `execMeshCommand` stdin into `auth secret rotate --stdin` from a follower, followed by a sync that proves the value came back and a `gh` sign-in on the leader, which runs no sync of its own. It refuses first if this machine holds no grant for the key, so the leader never changes while this machine cannot catch up. `--revoke-old` then ends the previous token through `POST /credentials/revoke`, using only a later 401 as proof, and confirms the new token still works.

## AU-B06 Native Auth Home and portable blocks

Declare `home` as a panel backed by `ui/home.js`. It uses `host.run` for the existing Auth reads. Project only the passkey count, local OAuth configuration, session signing presence, and the baseline verdict and findings. Treat malformed responses as unavailable. The panel accepts no credential input and calls no browser-network routes.

The root `DESIGN.md` defines the shared typography and green access-console palette. Independent Markdown blocks live under `ui/chunks/`. The access overview binds the native Home. Other blocks describe the operational workflow and bind only approved output fields. The `agent`, `secret` and `key` blocks carry operation metadata only, and their commands declare sensitive output. Jev receives catalog metadata through the host's existing Decision path.

The passkey owner exposes its state document through `PluginStateStore.documentPath`. Baseline audit reads the same owner passkey state as sign-in readiness and checks permissions on that document. Preserve the existing finding target name for CLI readers. A parse or authority error produces a severe finding without including filesystem paths or stored values.

Native Home supersedes the retired card and its old design. Keep the distinct account panel and browser Auth routes.

AU-B07. The native console reads three fixed resources through the host bridge. The parent verifies the Auth owner and explicit event declaration, requests existing scoped endpoints, and projects fields before replying to the sandbox. Secret values, fingerprints, and masked fragments never enter the frame. The native module owns the layout. The app keeps browser sign-in routes and the account menu entry.

AU-B08. The Auth-only bridge accepts fixed metadata, replacement, and delete operations. It sends only validated fields to the existing Auth owner endpoints and returns a success acknowledgement. Secret replacement uses a password field and the existing encrypted owner write. Deletion removes the stored record after confirmation. Provider revocation remains its separate workflow.


## G2 Collab compatibility — 2026-11-15

G2-A: Keep normal verifyCollaborationPassword unchanged. New explicit compatibility method loads Auth store first (locked store throws); prefers stored hash even when invalid, otherwise validates supplied bcrypt format and compares within Auth. No Auth store writes, no ambient JWT or password source.

## AU-B10 Scheduled credential maintenance

The per-node task invokes `auth secret maintain`. It selects the host Auth store and reuses account probes in check-only mode, with fixed trusted origins and credential-type checks. A second explicit response confirms a rejection for the same value. Removal remains blocked until the store-alias and deployment owners can prove coverage. Store administration based on a provider rejection uses that same boundary.

Due rotation uses `listRotationDue` and `rotateAuto`. The leader may stage a verified OpenRouter replacement for an opted-in inference key while the previous credential remains active. The recipe verifies workspace, creator, cap, reset, BYOK policy and expiry. External identities and key-specific guardrails require a supported policy transfer. An Auth state claim precedes minting so an uncertain attempt cannot mint a second key. A verified replacement and its provider ID are committed together through a conditional encrypted-store write. Browser/manual paths and shared-secret cutovers need deployment coordination. Scheduled receipts carry fixed statuses, and confirmed rejections enter the Auth audit by key name.
