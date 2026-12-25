# AUTH_CARD — Product Requirements Document

## AU-R9 — explicit grant synchronization

Provide a redacted, daemon-independent Auth CLI sync of the pinned leader's authorized grants. Refuse missing/invalid leader identity; no raw credential output, new store, unrelated login projection or automatic daemon activation. The manual HTTP pull must honor the same leader port.

## Cross-owner AI control integration — 2026-12-17 (IC-v2)

**Proposed interfaces:** IC-01/03/04/09/10. Shared research design: `tr-plugin-ai-safety:research/ai-control-integration-20261217.md` (SHA-256 `f4eb1188083a6fad1fa4992cba21f0324352a68176a0368a95728a4e4e49bf98`).

Exact principal/audience/operation scope, no ambient credential to agent, current expiry/revocation, independent approver and monotonic witness. Restore/rekey must not resurrect authority.


> **Project Prefix**: `AUTH_CARD`
> **Kanban State**: 🏗️ In Progress
> **Author**: Antigravity
> **Date**: 2026-10-25
> **Audit Reference**: `docs/projects/in-progress/AUTH_CARD/AUTH_CARD_AUDIT.md`

---

## 1. Executive Summary
The Auth & Secrets plugin manages biometric WebAuthn FIDO2 authenticators, Google OAuth identity bridges, hardware security key registrations, and the single global encrypted secrets store. This document formalizes product requirements for the bespoke `<tr-auth-card>` interface.

## 2. Problem Statement
Authentication interfaces frequently rely on generic administration tables and raw text dumps. The `<tr-auth-card>` interface must present access security, secret rotation horizons, and session health through an intentional, tokenized surface.

## 3. Goals and Non-Goals
### Goals
- Present four operational views: Passkeys, Google OAuth, Secrets Enclave, and Audit & Sessions.
- Implement tokenized palette styling (`--face-*`) bound to Emerald Enclave branding.
- Consume host tokens (`--text-primary`, `--border`) for seamless dashboard integration.
- Ensure all interactive touch targets meet or exceed 44px height.
- Respect reduced motion accessibility preferences.
- Maintain 100% clean validator status in `record.mjs`.

### Non-Goals
- Modifying underlying WebAuthn ceremony protocols or cryptographic functions.
- Transmitting secrets across UI event channels.
- Backing up encrypted secrets stores to external databases.

## 4. User Personas & Core Journeys
### Persona
- **Operator (Greg)**: Authenticates across mesh nodes, registers biometric passkeys, monitors Google OAuth tokens, and audits secret rotation deadlines.

### User Journeys
1. **Passkey Management**: Operator registers a hardware security key or inspects authenticated passkey credentials.
2. **Google OAuth Health**: Operator inspects token freshness and triggers identity synchronization.
3. **Secrets Audit**: Operator verifies that all secrets are bound and zero rotation schedules are overdue.

## 5. Functional Requirements
- **FR-1**: The card must declare an explicit `--face-*` custom property block at `:host`.
- **FR-2**: Dashboard host properties (`--text-primary`, `--border`) must govern text and border styling.
- **FR-3**: Missing or pending metrics must render as em dashes (`—`) without reassuring defaults.
- **FR-4**: Re-read actions must disable controls and indicate active progress.
- **FR-5**: All buttons and interactive inputs must satisfy the 44px minimum height rule.

## 6. Non-Functional Requirements
- **Performance**: Status renders within 25ms of payload receipt.
- **Security**: The interface must never receive, display, or transmit raw secret values.
- **Accessibility**: Full keyboard tab order and focus-visible indicators.

## 7. Success Criteria & Metrics
- `record.mjs` returns 0 errors and 0 card warnings.
- `node --test test/card-logic.test.mjs` passes 100% of tests.
- UI renders seamlessly across desktop and mobile screens.

### FR-Legacy: Legacy Code & Template Eradication
- Eradicate legacy copied template markup including metric strips, terminal deck readouts, and card layout wrappers.
- Prohibit simulated metrics or synthetic interval timers; all values must derive from authentic host execution channels.
- Enforce full design token integration declared in the design specification.

## Auth CLI and runtime acceptance — 2026-11-05

**AU-R1 (AU-B01/AU-B02).** Verify host dispatch for auth status, scoped key issue/list/revoke, password/session revocation, passkey registration and login, secret metadata and verified writes, and explicit OAuth account actions. Inventory responses must distinguish available configuration, verified access and failure. Authorization, origin/state/challenge failures and wrong-store reads must return explicit errors without disclosing secret values.

**AU-R2.** A card may show credential metadata and supported actions after the same owner-backed operations pass. A card test or fixture-generated identity cannot certify a real account, device or mesh member.

**AU-R3 (AU-B02).** Disable Google sign-in unless the host Auth store supplies complete callback configuration and an explicit account allowlist. Require an authenticated dashboard session for a password change. A scoped API token must never acquire dashboard password authority.

## `gh` login projection — 2026-11-07

**AU-R4 (AU-B04).** A token rotated once still lands on every machine. A `gh` login changed on a machine is never overwritten silently: the sync leaves it alone and tells the operator, once, what it holds that the store does not. Overwriting is allowed only when nothing is lost: `gh` holds no login, `gh`'s token is rejected by GitHub, or a known local login has returned to the store's account and scopes. A rotation in the store still wins over a local login, and says so.

**AU-R5.** The sync never widens a credential across the mesh on its own. Sharing a `gh` token with every machine takes an explicit operator command that shows the scope change first.

**AU-R6 (AU-B05).** An operator can rotate `github_token` from a signed-in `gh` in one command, including ending the old token, without handling the value.

## AU-B06 Native Auth Home and portable blocks

- Show registered passkey count, Google OAuth configuration, session signing setup and the result of an operator-requested baseline audit in Auth Home.
- Publish an owner-designed page block for each of the 11 declared Auth operations. Use portable SSSS with exact operation bindings and verified, non-sensitive JSON pointers.
- Keep the configuration and verification states distinct. Indicate unavailable reads explicitly. Describe the owner terminal or browser flow for sensitive operations and require explicit operator action for every change.
- Package the owner Home, root design and blocks together.
- Retire the card package and metadata. The account panel, Auth routes and CLI continue to own credential operations.
- Audit permissions and validity of the active passkey state. Report severe findings through the established nonzero exit and structured result.

- AU-B07. Make stored credentials the default Auth Home view. Show searchable real credential records, their repository bindings and rotation state, registered brains, and machines from Mesh. Move sign-in and audit into a separate view. Show per-source failures and preserve sensitive operations in authorized owner flows.
- AU-B08. Let the operator edit a credential label or repository binding, replace its value, and delete its stored record after explicit confirmation. Display errors and refresh the real inventory after a successful write.


## G2 Collab compatibility — 2026-11-15

G2-A: Add explicit verifyLegacyCollaborationPassword(username,password,hash) API; use encrypted record when present and never bypass it. Otherwise compare caller-selected persisted legacy bcrypt hash in Auth only. Bound input, reject malformed hashes, preserve bytes, return boolean, no migration or credential output.

## DOCS-QS-01 — Quick-start acceptance

Link the owner explanation to a repeatable first workflow and a useful next workflow. Describe prerequisites, output, and the boundary between local reads, writes, and provider use. The evidence must say which behavior was actually exercised. See [Quick start and screenshot](../../../QUICKSTART.md#local-verification).

## KEY-HEALTH-01 — Keys stay current without anyone asking

- Every node with a store runs `auth secret account-sync --all --remove-dead` nightly through Automations (`placement: per-node`).
- A key counts as dead only when its provider answers 401 on the key's own validity check, twice in a row in one run. 403, 429, 5xx and network failures are `key_valid: null` (unknown) and never remove anything.
- A dead key is removed from the store that owns it: on the mesh leader always (followers drop it on their next grant sync); on a follower only when the key is the node's own (not in `mesh_synced`); a leader-granted copy on a follower is reported and left for the leader. A dead value another store key shares is reported and kept, as `secret revoke` already refuses shared values.
- Each run sends one operator alert listing removed keys and keys left for the leader; no value is ever printed.
- Keys overdue for rotation are listed nightly (`rotation-due`) and those whose class rotates without a person (`rotate-auto` provider-API or self-generated routes) are rotated; the rest are reported.

## VB-W1 — Device credentials

Implement C1's session-only start, rate-limited claim and one-time scoped key disclosure. Pairing codes expire after 120 seconds. Operators can list and revoke devices and toggle `config:write` for one device. A revoked device loses Bearer access. Device records contain key IDs and contain no key values.

Use the coordinator's `device:record` registry and populate the universal SSSS fields. Generate kebab-case device IDs and record the revocation timestamp.

C7 callers receive `req.auth.device_id` for a verified active device key. Client input and ordinary PATs confer no device identity.

## Research removal for Total Recall 3.52.21

Remove the integration Research module and the legacy Research adapters from the Auth package for the 3.52.21 bundle. Keep credential and device operations available.


## Mesh Home profile layout

MH-PROFILE. Expose a verified account principal for profile preferences. Preserve existing sessions and devices. Bind new pairings to their verified account through the existing pairing authorization.

## Link Agent Wallet integration — 2026-12-12

Auth owns the Link connection lifecycle: least-privilege enrollment, grant visibility without secrets, protected credential storage, refresh, revocation and explicit reauthorization. Payment approval remains separate and Stripe-owned. No financial-insight permissions by default.

## December 12 — Payments owner implementation and verified Link approval boundary

Architecture decision approved by operator: the new dedicated Payments plugin (tr-plugin-payments / PAYMENTS_PLUGIN) owns provider-independent purchase requests, policy, approval orchestration and operational settlement state. Stripe remains provider-specific Link execution owner, Auth retains grants, Accounting retains evidence/books, AI Models requests replenishment, Automations schedules only explicitly approved policy. This supersedes earlier Stripe-owned orchestration language. Link native authorization is verified on Mac mini. Payments request/quote and provider approval foundation implemented; no merchant checkout execution, live charge, accounting posting or automatic recharge completed.

## December 12 — Auth-owned Link lifecycle and operator-reviewed Accounting evidence

Auth now owns link-status, link-connect and link-disconnect. The native CLI preserves a connected or pending session, requests payment-only enrollment, projects only safe status and validates pairing URL before returning it. Disconnect verifies local session clearing only; remote revocation requires Link Connections. Stripe delegates grant status to Auth. No native token export, duplicate store, or production logout. Focused 4/4 Link tests passed.

## FC-02 — external post-quantum event signer prototype (2026-12-15)

Require independently trusted key pins, distinct event and audit keys, bounded input, host-supplied exact-event authorization, durable signed audit before signature return and no private key in caller transport. Require candidate and installed dependency tests; strict production activation remains gated on independent audit anchors, cross-process authorization and revocation, worker transport and migration.

### FC-02 — signer audit witness contract

Require exact independently trusted audit head or explicit genesis, signed audit append and one-step CAS acknowledgement/readback before signature release. Deny missing, stale, malformed or unavailable witness and unanchored suffix; no silent recovery. Verify independent witness durability and access control before rollout.

Auth owns a narrow trusted-host speech approval signing interface; no generic signing endpoint or key export. New speech issuer uses pinned ML-DSA-87 and current explicit host policy.

Speech approval signing remains subject to the standard Auth regression and cross-owner acceptance requirements.

Dedicated media speech signing private keys must not be projected to application dotenv files or remote deployment payloads, even if explicitly selected.


AU-PHONE-1: Phone approval signing requires a pinned post-quantum key in Auth, exact request digest, verified principal with literal phone:approve scope, short expiry and independent owner authorization. Private signing keys must not be exported through general environment projection.


AU-B08 concurrency: create-only requests for the same credential may commit at most once; independent additions must survive, stale snapshots must fail explicitly, and normal credential writes must publish complete encrypted bytes with mode 0600. Preserve current synchronous API compatibility and avoid exposing passwords or credential values in logs, arguments or metadata.


AU-B08 result: ordinary gateway writes must carry the revision read from the selected store; unversioned snapshots may initialize only. A stale commit fails explicitly. Create-only retries on a fresh snapshot before audit; duplicate remains HTTP 409. No live credentials used in acceptance tests.


Rekey must serialize against normal gateway commits and competing rekeys, preserve committed credentials, and refuse stale writers. Acquire all store locks before taking snapshots; retain locks through verification or rollback.


Rekey acceptance: normal writers and rekey share a canonical lock. A snapshot can be saved only under its original carrier password and unchanged encrypted revision; restoring a buffer requires the live and incoming ciphertext to validate under the same password. No automatic restoration using retired credentials.


### Delegated household voice — 2026-12-17
Trusted application issuers may bind exact household tenant and subject identities to separately approved, expiring literal voice scopes. No email-derived Google impersonation, implicit grants, or general dashboard authorization.


### Checkpoint witness signing custody — 2026-12-17
Witness private keys must be generated on the independently administered owner node, never returned or put into ordinary Auth secrets, environment projections or Mesh grants. Enrollment is explicit, workspace-bound and refuses implicit replacement. The public key and pin are the only enrollment outputs. Existing Auth master-password rotation must preserve enrolled keys.

## Service credential custody — 2026-12-17

Require verified administrative authority for a reviewed, expiring service-credential plan; never allow wildcard scopes, arbitrary privilege expansion, silent replacement, or credential values in responses. Preserve existing secrets on conflict.

## Mesh Auto-Login, Email/SMS Verification Codes, Magic Links & Recovery · 2026-12-24

1. **Zero-Friction Mesh Auto-Authentication (`AU-MESH-01`):** Direct unproxied WireGuard/Headscale mesh browser requests (`isMeshIp` on `req.socket.remoteAddress` with zero `X-Forwarded-For` / `Forwarded` headers, when `network.mesh_auto_auth !== false`) authenticate automatically into a `dashboard_session` and receive a signed session cookie without a password prompt. Explicit `POST /auth/logout` sets an `HttpOnly` pause cookie (`tr_mesh_logged_out=1`) so operators and tests can still exercise logged-out state, clearable via `POST /auth/mesh-login` or any sign-in method. Scoped `Authorization: Bearer` tokens remain strictly bound to their declared PAT scopes.
2. **Passwordless Email & SMS 6-Digit Codes + Magic Links + Password Reset (`AU-PWDLESS-01`):** Operators can request a 10-minute, single-use 6-digit code and magic link delivered via Auth-configured transactional email (SMTP2GO) or SMS (Telnyx; zero Twilio), verify the code to sign in immediately, and optionally set or reset the dashboard password in the same step.
