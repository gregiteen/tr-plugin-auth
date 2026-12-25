# AUTH_CARD — Development Plan

## AU-B09 — remediation

Add a shared follower sync entrypoint, CLI dispatch and HTTP route port regression. Test leader skip, unavailable leader, port forwarding, and preserved local keys. Qualify owner release, deploy to MacBook and verify both Cloudroom status and workspace-check without a local daemon.

## Cross-owner AI control integration — 2026-12-17 (IC-v2)

**Proposed interfaces:** IC-01/03/04/09/10. Shared research design: `tr-plugin-ai-safety:research/ai-control-integration-20261217.md` (SHA-256 `f4eb1188083a6fad1fa4992cba21f0324352a68176a0368a95728a4e4e49bf98`).

AU-B01 and signer/recovery G2: exact grant/checkpoint readback, concurrent revocation/restart/partition/rollback checks, explicit trust custody. No live key issuance/rotation.


> **Project Prefix**: `AUTH_CARD`
> **Kanban State**: 🏗️ In Progress
> **Author**: Antigravity
> **Date**: 2026-10-25
> **Audit Reference**: `docs/projects/in-progress/AUTH_CARD/AUTH_CARD_AUDIT.md`
> **PRD Reference**: `docs/projects/in-progress/AUTH_CARD/AUTH_CARD_PRD.md`
> **Architecture Reference**: `docs/projects/in-progress/AUTH_CARD/AUTH_CARD_ARCHITECTURE.md`

---

## 1. Overview
This plan defines the steps required to finalize documentation for `<tr-auth-card>`, maintain 100% validator pass marks, and establish project tracking.

## 2. Work Breakdown

### Phase 1: Documentation & Standards Alignment
- **Task 1.1**: Initialize the 5-file project set in `docs/projects/in-progress/AUTH_CARD/`.
- **Task 1.2**: Align `ui/DESIGN.md` with active `--face-*` properties and screen hierarchies.
- **Task 1.3**: Validate unit test coverage in `test/card-logic.test.mjs`.

### Phase 2: Quality & Gate Verification
- **Task 2.1**: Run `node --test test/card-logic.test.mjs` to confirm screen and verdict logic.
- **Task 2.2**: Run `record.mjs` to ensure zero errors and zero card warnings.
- **Task 2.3**: Verify strict adherence to the preposition prohibition rule across documents.

## 3. Risk Mitigation
- **Secret leakage**: Ensure no testing artifact references plain secrets.
- **Component isolation**: Verify that Shadow DOM encapsulation prevents style bleed.

## Least-privilege secret grants (2026-10-29)

Finding: the leader (cloud) holds 130 secrets: 97 bound to a repo, 33 unbound, 39 that share a value with another key, 65 reporting an error status. A `*` grant sends all of them to a node, so one compromised node means rotating all of them.

Planned, in order:
1. Revocation deletes only keys the sync created (`mesh_synced`), never keys the node already held. Done in `src/secrets-sync.mjs`, spec added.
2. Parallel key fetch (8 at a time) so a laptop sync takes under a minute. Done.
3. Grant by repo: `mesh grants add --node <n> --repo <name>` (stored as `repo:<name>`, expanded on the leader). Done.
4. `auth secret prune`: read-only report of unbound, errored and duplicate keys. Done.
5. The mesh grants CLI warns on `*`. Done.

## Auth CLI and runtime acceptance — 2026-11-05

1. Run the auth suite in a disposable host/brain and map each CLI operation, supported route and card action to the owning module and required grant.
2. Exercise scoped grants and session invalidation with throwaway keys. Verify allowed and denied passkey/OAuth paths against a configured test origin and account. Record metadata only and revoke disposable tokens after the authorized test.
3. Prove direct installation and native host version compatibility, then verify the card against the same operations.

4. Repair OAuth's empty-allowlist and incomplete discovery behavior and the password rotation scope in the owning router. Add denied callback and bearer-token regressions before running the isolated owner suite.

## `gh` login projection — 2026-11-07

1. Record the pair and apply the decision table in `src/login-projections.mjs`; strip ambient GitHub tokens from `gh`'s environment.
2. Persist the record, audit and alert from `projectLogins` in `src/secrets-sync.mjs`.
3. Add `auth secret gh-login status|adopt|use-store`, with `adopt --revoke-old`, a plan shown unless `--yes`, and refusal of unknown options.
4. Cover each table row, the store record, the real child-process environment and the CLI in tests.
5. Raise the version, then document changing `gh` scopes in the auth reference and README.
6. After Greg's word, end the exposed token (AU-B05) and verify every node by fingerprint. Install 1.2.9 on the Mac mini with `total-recall plugin install <checkout> --replace`, then run `total-recall daemon ensure --restart`, because the running daemon keeps the old code loaded until it restarts. Then take one of two routes:
   - **All `gh` tokens (recommended).** Revoke the GitHub CLI app under GitHub's Authorized OAuth Apps settings, run `gh auth login -h github.com -p https -w`, then `auth secret gh-login adopt --yes`. This also ends the two `workflow` tokens below. `gh` stops working on every node until `adopt` finishes.
   - **The exposed token only.** Run `gh auth refresh -h github.com`, then `auth secret gh-login adopt --yes --revoke-old`. No gap, but the two `workflow` tokens stay valid, and GitHub does not document whether this revoke ends one token or the whole grant.

## AU-B06 Native Auth Home and portable blocks

1. Compare the owner manifest, route implementations and candidate frame against the documented Auth flows.
2. Add a native Home with live local readiness, a refresh control and the real baseline audit. Preserve structured failed audit results without rendering raw output.
3. Hand-author the root design and one SSSS block per declared operation. Bind the Home to the overview block and verify each safe response pointer. Keep credential output in its owner flow.
4. Run the candidate plugin creator Home check, the installed SSSS validator, owner tests and package inspection on the Mini. Exercise the Home against the candidate frame with disposable local state and verify failure states without live credential mutations.

5. Remove card metadata, module, card-only tests and its obsolete design file. Keep the account panel and credential route implementations.
6. Point baseline audit to the canonical passkey state. Verify a stale legacy JSON file is ignored, canonical insecure permissions are flagged, and malformed canonical state returns a structured finding. Repeat the native browser check against that state.
7. Classify agent sign-in as sensitive so the generic command UI keeps approval data in the owner terminal.

8. AU-B07. Implement the inventory console and explicit host reads. Remove the broken alternate panel and route Account → Secrets & Keys to the working console. Add owner SSSS blocks for the three inventories. Verify live counts, search, partial failure, refresh, and audit through the actual sandbox.
9. AU-B08. Add in-place metadata edit, value replacement, and confirmed deletion. Verify the authenticated owner routes using a disposable encrypted store and confirm the real dashboard shows the controls.

## A-040 deployment custody — 2026-11-15

Core's remote deploy wizard (localnet and VM branches) copied the whole encrypted store by SCP, sent a dotenv as base64 argv, wrote plaintext JSON named `secrets.enc`, swallowed failures and put the dashboard password in argv. Auth owns the repair in `src/secrets-deploy-custody.mjs` (runtime module `secrets-deploy-custody`):

1. `provisionDeployTarget` projects only explicit named keys from the local store and merges them into the remote `.env` managed block over SSH stdin. It never touches the remote `secrets.enc`, so existing remote Auth data survives.
2. It fails closed with a code and an action when the store, the key list or any named key is missing, or the remote write fails. It never broadens to the whole store.
3. `runRemoteWithStdin` delivers a secret such as the dashboard password on stdin to a fixed remote command, never in argv.
4. Core `src/cli/deploy.mjs` calls these through the owner loader and propagates failures.
5. Tests: `test/secrets-deploy-custody.spec.mjs` (canary absent from argv and output, preservation, fail-closed codes).


## G2 Collab compatibility — 2026-11-15

G2-A: Add method + disposable injected-store tests for valid/invalid bcrypt, wrong passwords, stored precedence, locked store and zero writes. Run only session-credentials focused spec in background on Mini; commit source/tests/docs + coherent patch version, no release.

## DOCS-QS-01 — Quick-start verification plan

1. Read the manifest, command help, and owner implementation.
2. Run the selected local CLI or isolated fixture and record its output and exit status.
3. Link the quick start and one shared capture, then verify all added relative links and whitespace. The [Quick start and screenshot](../../../QUICKSTART.md#local-verification) carries the outcome.

## KEY-HEALTH-01
1. Status-aware probes: 401 = rejected, everything else unknown. 2. `--remove-dead` with re-probe, ownership rule and shared-value removal. 3. One alert per run. 4. Nightly per-node tasks for account-sync and rotation. 5. Tests with injected fetch and stores; full suite; gate; install; one live run on the Mini and the cloud node; push; propagate.

## VB-W1 — Device credentials

1. Add the C1 scopes, default device policy, and device key lifecycle to Auth.
2. Add native SSSS device persistence and wire pairing and management routes through the host-mounted Auth router.
3. Verify the HTTP contract, expiry, parallel claims, rate limiting, privilege boundaries, storage, and revocation. Run the declared suite on this Mac mini and record its result.
4. Pin the C7 device ID projection in the W1 HTTP regression for valid device keys, ordinary PATs and revoked keys.
5. Ship the corrected `device:record` registry and validate emitted active and revoked records with the SSSS CLI.

## Research removal for Total Recall 3.52.21

Remove the retired Auth files and manifest entry, bump the matching package and manifest versions, run the configured Auth checks, and verify the exact Core projection and package inventory.


## Mesh Home profile layout

Exercise local and Google dashboard sessions and paired token provenance. Verify legacy devices and standard access tokens retain their existing authorization. Leave activation pending.

## Link Agent Wallet integration — 2026-12-12

Coordinate Stripe owner adapter; verify current Link auth and required scopes, test grant denial/expiry/revocation/upgrade and secure token handling; enforce redaction, no duplicate enrollment, and no unnecessary data scope. Document migration from CLI-native storage before production enablement.

## December 12 — Payments owner implementation and verified Link approval boundary

Architecture decision approved by operator: the new dedicated Payments plugin (tr-plugin-payments / PAYMENTS_PLUGIN) owns provider-independent purchase requests, policy, approval orchestration and operational settlement state. Stripe remains provider-specific Link execution owner, Auth retains grants, Accounting retains evidence/books, AI Models requests replenishment, Automations schedules only explicitly approved policy. This supersedes earlier Stripe-owned orchestration language. Link native authorization is verified on Mac mini. Payments request/quote and provider approval foundation implemented; no merchant checkout execution, live charge, accounting posting or automatic recharge completed.

## December 12 — Auth-owned Link lifecycle and operator-reviewed Accounting evidence

Auth now owns link-status, link-connect and link-disconnect. The native CLI preserves a connected or pending session, requests payment-only enrollment, projects only safe status and validates pairing URL before returning it. Disconnect verifies local session clearing only; remote revocation requires Link Connections. Stripe delegates grant status to Auth. No native token export, duplicate store, or production logout. Focused 4/4 Link tests passed.

## FC-02 — external post-quantum event signer prototype (2026-12-15)

Prototype implemented and exercised on synthetic candidate source. Retain permanent tests with compatible dependency; older installed runtime tests refusal. Next: independent checkpoint and rollback detection, cross-process audit serialization and bounded authenticated worker IPC; separate event authorization from signing service, integrate Total Recall consumers, rotate keys and validate recovery before live enablement. No production credentials or release changes.

### FC-02 — signer audit witness contract

Complete durable independent witness, authenticated worker IPC, restart/partition/crash tests, operator-reviewed suffix recovery and key lifecycle. Candidate test retained and older installed runtime refusal verified. Publish compatible SSSS dependency first; keep production strict activation separate.

Speech signer implemented and tested with ephemeral keys. Next qualify full Auth release and explicitly bind approved production key/pin; no automatic initialization.

Full Auth regression gate completed: 454/454 (51 Node and 403 Vitest). Production issuer key and policy are not provisioned.

Targeted env-export and deployment custody regression 37/37. Full Auth suite baseline 454/454 precedes this change. Review remaining credential export/replication paths before provisioning production media signing key.


Phone authorization progress: dedicated signer module and fixture tests implemented. Next compose with Phone owner confirmation resolution, provision a pinned Auth key through the approved custody path, and verify real host integration without a carrier call. Production activation remains a separate gate.


AU-B08 concurrency repair: first reproduce simultaneous synthetic create-only and different-key writes. Implement shared encrypted commit revision fencing, retry only safe local set operations on stale revision, then verify same-process and independent-process writes, stale sync/async refusal, and HTTP 409. Test existing Auth routes and session/OAuth compatibility before bundling; no live secret mutations.


AU-B08 source and targeted verification complete (99 tests across disjoint passing subsets, bcd4aa8). Remaining: full owner suite and package projection qualification, explicit rekey concurrency and older host compatibility, then Core gates on frozen source. Keep other concurrent Auth signing, grants and UI edits intact. No deploy or publication.


Reproduce simultaneous rekey race, implement shared store locks, prove concurrent rekey and ordinary commit behavior and run existing rekey/Keychain tests. No real password rotation or carrier changes.


Rekey concurrency focused qualification passed 44/44; commit c0ac874. Next full Auth owner suite and package qualification, synchronize verified Auth projection into Core and qualify immutable Core candidate. Explicit maintenance must avoid older noncooperating writers. No actual credential rotation, publication or deployment.


Full owner gate completed (462/462 tests); immutable owner source still needs reconciliation because cleanSource:false. Preserve concurrent approval signers, manifest and UI edits. Core projection includes rekey repair; no publication under an unqualified owner version.


### Delegated household voice — 2026-12-17
Implement isolated delegated voice grant ledger and test scope isolation, expiry, revocation, cross-issuer/tenant denial and dashboard/PAT rejection. Eddie consumes only verified household sessions with configured issuer; production grants remain explicitly reviewed.


### Checkpoint witness signing custody — 2026-12-17
Isolated signing custody implementation and 49 targeted tests passed with plugin compliance. Qualify the Auth release, integrate the production owner with explicit independent host administration and narrowly authorized enrollment, pin the generated public key, then mount the SSSS service. No private material has been generated on production. Review protected filesystem backup policy and operational recovery before enrollment.

## Service credential custody — 2026-12-17

Implement the internal owner capability and synthetic tests for scope review, redacted success, conflicts, verification failure and rollback. Live provisioning remains subject to the independent administrative control.

## Mesh Auto-Login & Passwordless Sign-In Rollout (`AU-MESH-01` / `AU-PWDLESS-01`) · 2026-12-24

1. **AU-MESH-01:** Add `isDirectMeshPeer` auto-session issuance, logout pause cookie handling, and `POST /auth/mesh-login` to `src/server-auth.mjs` and `src/routes/auth.mjs`.
2. **AU-PWDLESS-01:** Implement `src/passwordless-auth.mjs` (SMTP2GO email + Telnyx SMS 6-digit code & magic link + password reset), register in `plugin.json`, and add unit/route regressions in `test/mesh-and-passwordless-auth.spec.mjs`.
3. **AU-REL-22:** Run Mac mini test gates, bump `tr-plugin-auth` to `1.3.22`, publish to Total Recall Plugin Store, and install on Cloud leader and MacBook Pro.
