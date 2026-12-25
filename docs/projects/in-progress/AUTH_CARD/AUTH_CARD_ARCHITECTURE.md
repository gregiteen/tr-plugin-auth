# AUTH_CARD — Technical Architecture

## AU-B09 — grant synchronization boundary

Reuse syncGrantedSecrets and Mesh leader election. An explicit follower-only CLI uses the resolved leader IP and port and existing encrypted transactional store; the HTTP trigger delegates to the same helper. The leader is never overwritten by its own pull.

## Cross-owner AI control integration — 2026-12-17 (IC-v2)

**Proposed interfaces:** IC-01/03/04/09/10. Shared research design: `tr-plugin-ai-safety:research/ai-control-integration-20261217.md` (SHA-256 `f4eb1188083a6fad1fa4992cba21f0324352a68176a0368a95728a4e4e49bf98`).

Auth owns identity, credential/key custody, issuer and witness integration; SSSS wire/journal; Core policy; owner effects. Separate machine grants from human consent.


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

## DOCS-QS-01 — Workflow evidence boundary

The owner README links to authored documentation under `docs/`. The quick start describes local execution separately from configured runtime behavior. Only command discovery was exercised. Account or provider readiness needs separately authorized Auth access. The capture is stored once and linked from the [Quick start and screenshot](../../../QUICKSTART.md#local-verification).

## KEY-HEALTH-01
`provider-account-sync.mjs`: `fetchJson` records each response status for the probe that is running; after a probe, `key_valid: false` stands only when that probe saw a 401 (`rejected: true`), otherwise it becomes `null`. `removeDeadKeys(brainDir, results, { leader, run })` re-probes each rejected key once, then removes confirmed keys with `deleteSecret` under the ownership rule above and returns `{ removed, left_for_leader, kept }`. `syncAllSecretAccounts(…, { removeDead })` calls it and sends one `total-recall alerts send --source auth` summary. `plugin.json` gains per-node tasks for account-sync and rotation. Leader status comes from `leader-election.mjs`.

## VB-W1 — Device credentials

Use the host-mounted Auth router and the serving brain's existing access-key store. Keep a digest and an expiry for each pending pairing code in native Auth SSSS state. Consume the code through the store's version check before issuing a key. Write a tenant-private `device:record` document at `system/devices/<id>.md` under the serving brain's vault. Ship the device registry in Auth. Disclose the key after the device write succeeds. Revoke the key before marking the device revoked and writing `revoked_at`. Write last seen on the first Bearer use, then at most once per minute. The list shows newer access-key usage timestamps between device writes.

Project the device ID from the current access-key record onto `req.auth` after checking the linked active device and current key. W5 uses this principal for C7.

## Research removal for Total Recall 3.52.21

Auth no longer loads background Research from the Core host. Remove the manifest entry and the retired adapters at their source so the bundled projection omits them.


## Mesh Home profile layout

Derive a namespaced principal only from verified dashboard session claims. Persist it in the protected device pairing and record paths. Grant a profile-only layout scope to new device credentials. Leave legacy devices without a principal until authenticated pairing establishes one.

## Link Agent Wallet integration — 2026-12-12

Production Link adapter must obtain only an authorized customer grant through Auth, not a merchant Stripe key. Native CLI-managed storage is the interim onboarding proof; integration must define secure storage, local executor boundary, refresh, expiry and revocation. Never sync plaintext tokens or card credentials across the mesh.

## December 12 — Payments owner implementation and verified Link approval boundary

Architecture decision approved by operator: the new dedicated Payments plugin (tr-plugin-payments / PAYMENTS_PLUGIN) owns provider-independent purchase requests, policy, approval orchestration and operational settlement state. Stripe remains provider-specific Link execution owner, Auth retains grants, Accounting retains evidence/books, AI Models requests replenishment, Automations schedules only explicitly approved policy. This supersedes earlier Stripe-owned orchestration language. Link native authorization is verified on Mac mini. Payments request/quote and provider approval foundation implemented; no merchant checkout execution, live charge, accounting posting or automatic recharge completed.

## December 12 — Auth-owned Link lifecycle and operator-reviewed Accounting evidence

Auth now owns link-status, link-connect and link-disconnect. The native CLI preserves a connected or pending session, requests payment-only enrollment, projects only safe status and validates pairing URL before returning it. Disconnect verifies local session clearing only; remote revocation requires Link Connections. Stripe delegates grant status to Auth. No native token export, duplicate store, or production logout. Focused 4/4 Link tests passed.

## FC-02 — external post-quantum event signer prototype (2026-12-15)

Auth-owned runtime module ssss-event-signer exposes an experimental trusted-host factory with publicKey/keyId/signBytes only. It opens Auth encrypted custody internally and appends a digest-only issuance record using the separate audit key directly in a strict SSSS store, rather than generic getSecret audit. Capability marker externalEventSigningVersion=1 prevents downgrade. Explicit workspace scope and caller authorization are mandatory. This is not a sandbox, network service, or a replacement for Auth generic audit; owner-only file access is assumed.

### FC-02 — signer audit witness contract

Required witness.read() -> checkpoint or explicit null genesis; witness.advance({previous,next}) -> true only after durable atomic CAS. Separate local issuance.lock spans verification, append and witness acknowledgement. No local witness fallback; no distributed lock or production service implemented. Key rotation must coordinate with issuance transaction.

Registered speech-approval-signer runtime module. Reads only explicit MEDIA_SPEECH_*_PRIVATE_KEY reference through audited requireReady Auth secret store, validates public-key pin and ML-DSA-87, exact bounded approval fields and current actor/policy authorization. No implicit key provisioning or permission changes. Existing SSSS event signer remains separate.

Actual installed Auth session, grants and speech signer modules successfully exercised through the EDDIE production host using ephemeral test credentials and provider doubles.

secretMatchesTarget now denies MEDIA_SPEECH_*_PRIVATE_KEY for global, repository, wildcard and explicit key projection; deployment custody shares this predicate. Other credential matching unchanged. Further review of key custody, direct retrieval and mesh replication remains necessary before production issuer provisioning.


### Phone approval signing
The runtime module phone-approval-signer exports createPhoneApprovalSigner. Auth reads the dedicated key reference via its host secrets store, validates ML-DSA-87 and the pinned public key, checks exact approval fields and scoped actor authority, and delegates confirmation policy to the trusted host. It returns only the public key and signature operation. No generic signing endpoint or fallback to classical signatures.


AU-B08: use the pinned SSSS native cross-process file lock and ciphertext revision compare-and-commit at the Auth gateway. Carry an in-memory revision from load to save; a stale write fails rather than overwriting newer ciphertext. Both sync and async gateway commits must share the lock; only encrypted bytes cross the private child input channel. No new credential store. Explicit rekey and noncooperating legacy writers remain separately gated.


Commit bcd4aa8: `secrets-commit-worker.mjs` accepts encrypted bytes through stdin, shares the pinned SSSS file lock and performs revision compare plus atomic mode-0600 publication. Snapshot metadata follows in-memory object spreads but never serializes into credentials. A synchronous caller invokes a separate worker so it does not block a same-process async lock holder. Existing multi-carrier rekey is a separate maintenance transaction and has not been qualified against concurrent gateway writers.


Reuse a single Auth-owned path normalization and native SSSS lock helper in both ciphertext publication and multi-store rekey. Acquire canonical store paths in sorted order to prevent deadlock. No alternate encrypted store or scheduler.


c0ac874 extracts Auth's common SSSS-backed store commit lock. Canonical paths are deduplicated and sorted before acquisition; rekey holds all selected store locks across staging, commit, verification and rollback. Ordinary snapshot carrier proof is process-local and private; only ciphertext is transmitted to the commit worker. This is cooperative local serialization, not a distributed rekey protocol or crash-safe multi-carrier journal.


### Delegated household voice — 2026-12-17
Expose a separate delegated voice grant ledger via existing profile-grants runtime module. SHA-256 identity binds canonical HTTPS issuer, tenant, subject; fixed voice scopes, separate SSSS state; no generic authority method or public grant route.


### Checkpoint witness signing custody — 2026-12-17
Auth-owned checkpoint-witness.enc is a purpose-specific encrypted signing compartment alongside the ordinary secrets.enc, using the same AES-256-GCM/scrypt primitives, private file modes and native ordered store locks. It is not a second generic secret inventory. The trusted host runtime exports explicit enrollment and receipt signing, not the raw key. Both main store and compartment participate in a transactional rekey; initial provisioning holds both locks and rekey refuses a concurrently appeared compartment. This protects ordinary projection paths, not a compromised host administrator or whole-filesystem backups.

## Service credential custody — 2026-12-17

An internal Auth owner module will compose existing key issuance and encrypted storage, with a verified operator-approval port and revocation compensation on failure. Cross-store writes are not a single database transaction; never report success without readback. No unattended public route or agent-facing issuance path.

## Direct-Mesh Session Trust & Passwordless Challenge Architecture · 2026-12-24

- **`isDirectMeshPeer(req)` (`src/server-auth.mjs`):** Evaluates `isMeshIp(req.socket?.remoteAddress) && forwardedClientIps(req).length === 0 && req.cookies?.tr_mesh_logged_out !== '1'`. Evaluated in `requireAuth` only *after* `Authorization: Bearer` and existing `session` cookie checks so scoped PATs never escalate privileges and loopback (`127.0.0.1`/`::1`) tests remain unaffected.
- **`createPasswordlessAuth` (`src/passwordless-auth.mjs`):** Resolves operator email and E.164 phone destinations plus SMTP2GO and Telnyx credentials dynamically from `security.yml` and the encrypted host secrets store (`hostSecretsBrainDir()`), with zero hardcoded personal identifiers. Stores only SHA-256 hashes of 6-digit numeric codes and 256-bit magic tokens in bounded memory (`TTL = 10m`, max 5 verification attempts), exposing `POST /auth/recovery/send`, `POST /auth/recovery/verify`, `GET /auth/magic`, and `POST /auth/mesh-login`.
