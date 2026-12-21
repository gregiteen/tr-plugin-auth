# AUTH_CARD — Project Tracker

> **Project Prefix**: `AUTH_CARD`
> **Kanban State**: 🏗️ In Progress
> **Author**: Antigravity
> **Date**: 2026-10-25
> **Audit Reference**: `docs/projects/in-progress/AUTH_CARD/AUTH_CARD_AUDIT.md`
> **PRD Reference**: `docs/projects/in-progress/AUTH_CARD/AUTH_CARD_PRD.md`
> **Architecture Reference**: `docs/projects/in-progress/AUTH_CARD/AUTH_CARD_ARCHITECTURE.md`
> **Plan Reference**: `docs/projects/in-progress/AUTH_CARD/AUTH_CARD_DEVELOPMENT_PLAN.md`

---

## 1. Project Overview
Track Auth dashboard access, credential workflows and the portable Home.

## 2. Phase 0 — Audit & Discoveries
- [x] Complete auth card audit (`AUTH_CARD_AUDIT.md`)
- [x] Verify complete tokenization in `ui/card.js`
- [x] Verify zero credential leakage paths in card template
- [x] Confirm clean validator status in `record.mjs`

## 3. Phase 1 — P0 & P1 Remediation
- [x] Author PRD, ARCHITECTURE, and DEVELOPMENT_PLAN
- [x] Confirm `--face-*` properties match Emerald Enclave specifications
- [x] Confirm unit test coverage in `test/card-logic.test.mjs`

## 4. Phase 2 — Verification & Gate Enforcement
- [x] Run `node --test test/card-logic.test.mjs` (4/4 passed)
- [x] Run `record.mjs` to verify zero errors and zero card warnings (25 passed, 0 card warnings)
- [x] Confirm no sentences end with prepositions in document files

---

## 5. Action Log
| Timestamp (UTC) | Agent | Action Description | Outcome |
|---|---|---|---|
| 2026-10-25T19:11:30Z | Antigravity | Authored initial AUTH_CARD_AUDIT.md | Complete |
| 2026-10-25T19:11:50Z | Antigravity | Authored PRD, ARCHITECTURE, and DEVELOPMENT_PLAN | Complete |
| 2026-10-25T19:12:10Z | Antigravity | Authored AUTH_CARD_PROJECT_TRACKER.md | Initialized |
| 2026-10-25T19:12:15Z | Antigravity | Executed test/card-logic.test.mjs and record.mjs | 4/4 tests pass, 25 passed in validator, 0 card warnings |
| 2026-10-25T19:55:00Z | Antigravity | Established docs/projects/README.md and repo-scoped auth-project-management skill | Provisioned |

## Legacy card verification

- [x] Inspect card rendering on dark dashboard at 360px mobile viewport
- [x] Inspect card rendering on dark dashboard at 768px tablet viewport
- [x] Inspect card rendering on dark dashboard at 1280px desktop viewport
- [x] Confirm complete eradication of legacy template code and simulated state

---

## Auth CLI and runtime acceptance — 2026-11-05

- [ ] AU-B01. Publish an operation and authority matrix for the installed CLI/routes, including explicit OAuth refresh and mesh projection ownership. Prove clean install and dependency compatibility.
- [ ] AU-B02. Record CLI, API and real browser authentication evidence on authorized disposable accounts. Include denied/expired grants, password change followed by logout/re-login, secret metadata and no credential exposure.

- [x] AU-B02 source control. Require explicit Google account authorization and the dashboard-session credential type. Verify redacted discovery and negative cases in disposable tests.

- [x] AU-B04 source. `gh` login changes survive the sync and are reported; scope changes documented. 46 Node and 278 Vitest tests pass.
- [ ] AU-B04 live. After Greg's word, install 1.2.9 on each node, and show a real `gh auth refresh` surviving two sync cycles.
- [ ] AU-B05. End the `github_token` printed into a transcript on 2026-11-07, and decide whether to end the two unheld `workflow` tokens with it (development plan, step 6). Waits on Greg's word.

## Native Auth Home and portable blocks

- [x] AU-B06 audit. Inventory the owner CLI and compare the legacy browser panel with the authenticated native frame.
- [x] Build the native Home and hand-author portable coverage for every owner operation.
- [x] Retire the Auth card and check the active passkey document in baseline audit.
- [x] Verify terminal-only treatment of secret, key and agent sign-in output.
- [x] Verify owner tests, SSSS validation, package contents, and isolated preview behavior.

## ✅ Phase 3: Quick-start walkthrough

Goal: document the local workflow and capture evidence for the supported path.

- [x] DOCS-QS-01. Add an owner guide with command syntax, safe first run, expected result, and effect boundaries. [Quick start and screenshot](../../../QUICKSTART.md#local-verification).
- [x] Capture actual CLI or owner-fixture output and link it from the guide. [captured output](../../../evidence/quickstart-cli.png).

### Verification log

- 2026-11-21 — `total-recall auth --help`. Installed command help only; exit 0.

### Mesh Home profile layout

- [ ] MH-PROFILE. Verify revisioned Edit, Save and Cancel with local-account profile isolation and a reload of the real Home.

## Action Log

| Timestamp | Actor | Action | Outcome | Evidence |
|---|---|---|---|---|
| 2026-10-25T19:50:00Z | Antigravity | Author comprehensive five-file specification suite | Complete AUDIT, PRD, ARCHITECTURE, DEVELOPMENT_PLAN, and PROJECT_TRACKER | `docs/projects/in-progress/AUTH_CARD/` |
| 2026-10-25T20:22:00Z | Antigravity | Eradicate ungrounded "Enclave" terminology across UI and tests | Replaced with clean "Secrets" and "Secure" labels; all 41 node tests and 198 vitest specs pass | `ui/card.js`, `ui/DESIGN.md`, `test/card-logic.test.mjs` |
| 2026-10-25T20:47:00Z | Antigravity | Execute responsive visual verification across 360px, 768px, and 1280px breakpoints and confirm zero legacy stubs | Verified responsive layout, touch targets >= 44px, and clean validator record | `ui/card.js`, `AUTH_CARD_PROJECT_TRACKER.md` |
| 2026-10-29T17:22:04Z | Claude (Sonnet 5.5) | Greg: secrets must reach every mesh node automatically, including a gh login. Finding: sync is grant-based and the leader's grant list was empty, so nothing synced; the policy must be edited on the leader (cloud), not on a follower. Fix: leader grants `*` to macmini, gregs-macbook-pro, chromebook; new `src/login-projections.mjs` signs `gh` in from `github_token` and runs `gh auth setup-git`; `syncLoop` calls it after every sync, even when the leader is unreachable; `test/login-projections.spec.mjs` (5 specs) | 14 vitest specs pass (login-projections, secrets-sync-grants). Leader node does not run syncLoop (daemon-loop skips leaders), so its gh login is not refreshed automatically; open item |
| 2026-10-29T17:43:28Z | Claude (Sonnet 5.5) | Greg questioned syncing all 130 secrets everywhere. Analysis via `auth secret list` on the leader (counts above); granted `*` to three nodes earlier at his request for all secrets, then narrowed the MacBook and Chromebook grants to `github_token` and stopped a MacBook sync before it wrote. Fixed revocation so it cannot delete a node's own keys (`mesh_synced`), added bounded parallel fetch | 16 vitest specs pass (secrets-sync-grants, login-projections). Mac mini grant is still `*` because it already holds the full store; grants 3-5 in the development plan are open |
| 2026-10-29T17:47:40Z | Claude (Sonnet 5.5) | Least-privilege grants: `repo:<name>` grants resolve on the leader to the keys bound to that repository (`expandRepoGrants`, wired into both mesh routes); read-only `auth secret prune` report (`src/secrets-prune.mjs`); the mesh CLI gained `--repo` and a warning on `*` (tr-plugin-mesh) | 22 specs in the touched files pass; plugin and mesh suites run before commit. Registered repos per node: Mac mini 60, MacBook 0, cloud 1 (total-recall), so the MacBook and Chromebook get `github_token` only and the Mac mini gets repo grants instead of `*` once the leader runs this code |
| 2026-11-04T19:56:33Z | Claude (Opus 5.5) | Pipe truncation: every report ending in `process.exit(1)` in `src/cli-secret.mjs` lost output past 64 KiB when read through a pipe, which is how the host reads this CLI. Added `src/exit-after-flush.mjs` and replaced all 39 such exits with `await exitAfterFlush(1)`; the raw-mode Ctrl-C exit stays. The reported `secret list --json` cut itself lived in the host (`total-recall` `bin/total-recall.mjs`, fixed there). Installed the declared dev dependencies, which were missing and stopped the suite running. | Test failed before ("lost output: got 65536 bytes") and passes after; full suite 44 node tests and 217 vitest tests pass. Uncommitted, not published. | `src/exit-after-flush.mjs`, `src/cli-secret.mjs`, `test/stdout-pipe.test.mjs` |
| 2026-11-05T22:29:09Z | Codex | Audited the current plugin backend and CLI, ran the owner suite on the Mac mini, and updated the five project documents in order | 44 Node tests and 224 Vitest tests passed, exit 0. Runtime acceptance remains open. | [Audit](AUTH_CARD_AUDIT.md) |
| 2026-11-05T22:31:46Z | Claude (Opus 5.5) | On Greg's word: release 1.2.6 with the pipe flush fix. Direct `node cli.mjs` runs now name the host requirement instead of a generic store failure. | Direct-run test failed before and passes after; full suite 46 node and 224 vitest tests pass, exit 0. | `cli.mjs`, `src/host-runtime.mjs`, `test/direct-run.test.mjs` |
| 2026-11-05T23:48:21Z | Codex | Repaired host OAuth settings and authorization. Google requires a valid callback and explicit allowlist, rechecks the allowlist after identity verification and shares the Auth store across CLI and routes. Password changes require a dashboard session. | Auth 1.2.7, disposable Mac mini `npm test` exit 0. 46 Node and 226 Vitest tests passed. Live account and physical passkey acceptance remain open. | `src/google-oauth.mjs`, `test/google-oauth.spec.mjs`, `test/google-routes.spec.mjs` |
| 2026-11-06T00:01:00Z | Claude Code (Opus 5.5) | Added `secret revoke` on Greg's word, to end the OpenClaw DigitalOcean token through auth (AU-B03). Version 1.2.8. | Unit tests pass. Live result recorded below once run. | `src/provider-token-revoke.mjs`, `test/provider-token-revoke.spec.mjs` |
| 2026-11-06T03:39:00Z | Claude Code (Opus 5.5) | Installed 1.2.8 and revoked OpenClaw's DigitalOcean token live (AU-B03). | Request 200, then 401 from DigitalOcean, then store entry removed; the audit log shows `revoke` then `delete` at 2026-11-06T00:10Z. `DIGITALOCEAN_API_TOKEN` still authenticates. The endpoint is documented for OAuth tokens and also ended this personal token. An unknown option and a shared value were both refused live, before any network call. Node tests 0 failures, Vitest 237 of 237. | `src/provider-token-revoke.mjs`, [DigitalOcean OAuth API](https://docs.digitalocean.com/reference/api/oauth/) |
| 2026-11-07T06:05:00Z | Claude Code (Opus 5.5) | AU-B04 audit and design recorded. Incident AU-B05: a diagnostic `gh auth token` printed the live `github_token` into the session transcript; value not recorded here; reported to Greg at once. Also ran `auth secret meta github_token` as if it were a read: it writes, with an empty patch nothing changed (`updated_at` unchanged, one `meta` audit line). | Rotation pending Greg's approval. |
| 2026-11-07T06:20:00Z | Claude Code (Opus 5.5) | AU-B04: sync keeps a per-node pair of fingerprints, leaves a changed `gh` login alone and reports it once; rotation still lands; `auth secret gh-login status\|adopt\|use-store`, with `adopt --revoke-old`. Version 1.2.9. Auth reference and README document changing scopes. | `npm test` on the Mac mini, exit 0: 46 Node and 278 Vitest tests. Reintroducing the old overwrite fails 7 specs, and four more mutations each fail. Real `gh` and GitHub: live probes return ok, rejected and unknown as designed, a dead store token and an offline network both left the login untouched (fingerprint `f35099fe1e40` before and after), `gh-login status` works against the real store. Not shown: adopt, use-store and revoke against real tokens, a real refresh surviving the installed sync, and whether `/credentials/revoke` ends only the one token. Not installed, pushed or released. |
| 2026-11-07T06:32:00Z | Claude Code (Opus 5.5) | Added the two unheld `workflow` tokens to the AU-B05 plan, reported by the session pushing the history rewrite. Fixed `adopt` and `status` reporting every scope as gained when the stored token is dead, a path the recommended route takes. Nothing revoked or rotated; that session's message is not Greg's approval. | `npm test` on the Mac mini, exit 0: 46 Node and 280 Vitest tests. |
| 2026-11-07T06:38:00Z | Claude Code (Opus 5.5) | Greg's timing for AU-B05, relayed by the session pushing the history rewrite: "When the fix is ready". Timing only: the install, the route and any push or release still need his word. Found that the daemon imports plugin code once, so the install also needs a daemon restart. | Read-only checks: commits in place, `gh` and store both still `f35099fe1e40`, installed plugin still 1.2.8. |
| 2026-11-07T06:40:00Z | Claude Code (Opus 5.5) | Flaw found while Greg started the sign-in: a new token with the same scopes as the store was re-projected over, which would have undone a rotation before `adopt` ran. The sync now keeps it unless a known local login has returned to the store's scopes. | `npm test` on the Mac mini, exit 0: 46 Node and 283 Vitest tests. |
| 2026-11-07T22:28:25Z | Claude Code (Opus 5.5) | AU-B05 closed on Greg's "Keep workflow" and "make sure gh is logged in everywhere". The exposed `f35099fe1e40` is rejected by GitHub. Ran `auth secret gh-login adopt --yes` (no `--revoke-old`: already dead), so `github_token` is `6d5bb3353010` with gist, read:org, repo, workflow. **Found and fixed: the MacBook had never synced.** Its `config/leader.json` named the leader with no port, so its sync asked port 3000 while the leader answers on 3900; `mesh leader-pin 100.64.0.1 --port 3900` fixed it. Its store held a third token, `0e0a61fe8ed6`, without read:org. The MacBook runs with `DISABLE_DAEMON=true` by design (the cloud owns the daemon), so no follower sync ever runs there; the plugin's own `syncLoop` was run once by hand. **Open: a follower with no daemon has no CLI to sync (`auth secret sync` does not exist), so the next rotation will not reach the MacBook on its own.** | Fingerprints match on all three reachable machines: Mac mini, cloud and MacBook `gh` and store `6d5bb3353010`, and each reads a private repo with `git ls-remote`. Chromebook offline. iPhone cannot run `gh`. Auth 1.2.9 is bundled in Total Recall 3.44.0; the cloud daemon still runs older auth code until its server is replaced. |
| 2026-11-08T08:50:56Z | Codex | AU-B06 audited Auth 1.2.9 and recorded the Home, safe command bindings and coverage plan in the five project documents. | Ready preflight and Codex route. Found 11 operations, no declared Home and a legacy panel requiring direct browser access. | [Audit](AUTH_CARD_AUDIT.md) |
| 2026-11-08T08:59:48Z | Codex | Added the card retirement and canonical passkey audit fix to AU-B06 after the browser exercised the real readiness and audit bridge. | The legacy path can create false results. Native Home, SSSS and package gates passed before the added fixes. | [Audit](AUTH_CARD_AUDIT.md) |
| 2026-11-08T09:03:47Z | Codex | AU-B06 retired the Auth card, repaired the canonical passkey audit, and verified the owner package on the Mini. | 43 Node and 283 Vitest tests pass, with 15 targeted Auth tests passing after the final sensitive-operation assertions. Candidate manifest and Home checks passed 19 of 19. The SSSS CLI accepted 11 blocks, all 11 operations are covered and 11 safe pointers matched real responses. A disposable Chrome frame verified readiness, refresh, clean and flagged audits, a partial read failure and a 360px viewport. The package contains both native panels and all blocks. | [Development plan](AUTH_CARD_DEVELOPMENT_PLAN.md) |

## AU-B07 · Auth inventory

- [x] Show the real encrypted credential inventory, registered brains and Mesh machines in Auth Home. Keep sign-in readiness and audit available.
- [x] Verify the installed owner blocks, scoped host reads, dashboard navigation, and actual inventory in the browser.

2026-11-08, Codex. The authenticated local preview rendered 199 credential records, 70 brains, and 5 machines. The browser filter returned 11 matching credential records and cleared back to 199. The installed catalog reported 13 page blocks, 11 of 11 operations and no diagnostics. The owner suites passed 43 Node tests and all 283 Vitest tests across the main run and a rerun of nine HTTP tests with disposable loopback access.

- [x] AU-B08. Add and verify real credential metadata edit, replacement, and deletion from Auth Home.
- [x] AU-B08. Trace the Twilio binding history and record current usage evidence.

2026-11-08. The live browser rendered three Twilio rows with Edit and Delete. Verified the repository field, protected value input, and typed delete confirmation without changing those records. The Dabber alias filter displayed one repository option and 15 credential records. A scoped HTTP test against the disposable encrypted store verified metadata edit, value replacement, deletion, and read-only denial. See the audit for the import history and the legacy auth token consumer.

## AU-B09 · A-040 deployment custody

- [x] Replace whole-store copy, argv dotenv, plaintext fallback and argv password in core deploy with Auth-owned scoped provisioning (`secrets-deploy-custody`).
- [x] Focused tests pass on the Mini for both wizard paths, failure propagation, preservation and canary absence.

2026-11-15. Plan recorded in the development plan before implementation.
2026-11-15, Claude. Auth focused run: secrets-deploy-custody and secrets-remote-deploy specs, 11 of 11 pass (exit 0). Core deploy-custody and deploy specs, 11 of 11 pass (exit 0). No live SSH, provider or deployment was used.
2026-11-15, Claude. Added status and single-stdin-delivery assertions; core now probes remote --dashboard-password-stdin support and no longer persists the dashboard password. Auth 11 of 11 and core 17 of 17 pass.
2026-11-15, Claude. A-040 review fixes: the projection and project binding complete before any SSH, with an explicit project path. Outcomes are redacted. Targets, SSH options and remote paths are allow-listed and shell-quoted, with relative paths resolved under the remote HOME. Core pins `npm exec --package=total-recall-brain@<version>` for the probe, the deploy and generate-pat. Auth 16 of 16 and core 22 of 22 focused tests pass.
2026-11-15, Claude. Review fixes: remote write failure now reports commit-unknown with a verify-first action, a failed read reports nothing written, malformed or missing metadata rows and non-array key lists are refused, and remote commands run under sh -c with HOME-relative quoting that a real-shell test exercises. Auth bumped to 1.3.2 in package.json, package-lock.json, plugin.json and skills/auth/SKILL.md. Full declared Auth suite (npm test) on the Mini: Node tests plus 38 Vitest files, 301 of 301, EXIT 0.


## G2 Collab compatibility — 2026-11-15

2026-11-15T23:25Z · Codex · Collab G2 requires narrow Auth-owned legacy verification; existing five docs updated sequentially. Isolated codex/collab-legacy-auth based ba2964d; original dirty owner untouched. Focused API change/test pending.

2026-11-15T23:30Z · Codex · G2-A complete: explicit Auth legacy bcrypt verifier prefers encrypted hashes, refuses locked/invalid credentials, performs zero writes. Focused session-credentials spec 7/7, actual exit 0; fixture-only stores. Version 1.3.3, no publish/deploy.

2026-11-16T00:07:54+00:00 · Codex · Parent-authorized G2 Auth integration: fresh ready context and Git owner guarded-push protocol loaded; main fast-forwarded to89066e0. Pre-existing package dependency edits restored through selective stash and remain unstaged (core pin3.48.0), OpenWiki dirty/untracked files untouched. Declared full npm test running in canonical Mini owner checkout; Node phase43/43 passed, Vitest still running. Auth1.3.3 package dry-run closure88 files, zero runtime records/credentials. No core source changes or full/global checker.

2026-11-16T00:09:06+00:00 · Codex · Full declared Auth npm test completed in actual Mini main: Node43/43 and Vitest38 files/302 tests passed (345 total), actual exit0. Source main contains89066e0; package/manifest/lock/root-lock versions1.3.3. Original core dependency pin3.48.0 and matching lock edit remain unstaged and preserved; original OpenWiki files untouched. Package closure88 source files, zero runtime records or credentials. No live data migration, native credential fallback, core changes or full/global checker. Ready for Git-owner guarded source push.

| Timestamp (UTC) | Agent | Action / files or commands | Result | Evidence |
| --- | --- | --- | --- | --- |
| 2026-11-21T07:54:30Z | Codex | DOCS-QS-01 owner README, guide, local command, and linked capture | Installed command help only; exit 0. | [Quick start and screenshot](../../../QUICKSTART.md#local-verification) · [captured output](../../../evidence/quickstart-cli.png) |
| 2026-11-29T21:20:00Z | Codex | Resumed the scheduled credential maintenance work. The Auth manifest has no maintenance task. Existing provider probes use the same unsuccessful state for rejected credentials, permission errors, throttling and provider failures. The maintenance path needs an explicit provider rejection and complete store and deployment evidence before removal. | Initial implementation run stopped before execution because the Mini ran out of disk space. After space was reclaimed, the retry was refused before execution by the configured Metaharness hourly token limit. No live credential operations ran. | Metaharness jobs `mx2bx2ej-a86aeccb` and `mx2cdahi-8e7ef3b6` |

## KEY-HEALTH-01 — 2026-11-30

- [x] Codex's 2026-11-21 origin hardening and sign-in runbook committed (de195d6); baseline 43 + 328 tests
- [x] Probes: 401 = rejected; 403/429/5xx/network = unknown (`runProbe`)
- [x] `account-sync --remove-dead [--dry-run]`: re-probe, ownership rule, shared values kept, one alert; `rotate-auto --due` rotates only marked keys a person need not rotate
- [x] Found while building: `prune` and `fingerprint` read `fingerprint_full`, which `listSecretsMeta` never returns, so duplicate values were never reported; both now read `fingerprint`
- [x] Nightly per-node tasks: account-sync 02:40, rotation 03:10; `dead-key` alert event
- [x] Found by the first live dry run: it would have removed `JSN_NOTIFY_OPERATOR_PHONE`, `DEVELOPER_TELNYX_MESSAGING_PROFILE_ID` and `DABBER_TELNYX_PUBLIC_KEY`, values matched to the Telnyx probe by name. Removal now also requires that the probe accepted the key before (`key_last_valid_at`, kept across syncs)
- [x] The `secret` command ran under the host's 30 s default; now 600000 ms
- [x] npm test: node + 346 vitest; gate exit 0; installed on the Mini, the cloud leader and the MacBook (1.3.9; peer install refused auth, GitHub install used); pushed
- [x] Live dry runs remove nothing. Mini (2.5 min): 10 rejected values reported. Cloud leader (5 min): STRIPE_API_KEY + PORTFOLIO_SITE_STRIPE_SECRET_KEY (one shared value), STRIPE_SECRET_KEY, PORTFOLIO_SITE_GOOGLE_GENERATIVE_AI_API_KEY rejected with 401; JSN_NOTIFY_OPERATOR_PHONE is not a credential
- [ ] First scheduled runs 02:40 / 03:10 on each node
- [ ] Operator review of the rejected Stripe and Google keys (live production values)

- 2026-12-01T21:01:32Z — Codex verified the owner dependency update to SSSS 0.14.8. The configured gate commands passed on the Mac mini. Project scaffold repair separately reported a current 0.14.8 receipt.

## VB-W1 — Device credentials

- [x] Implement and verify the Auth portion of C1 for A-001 and A-010.


## Cross-owner AI control integration — 2026-12-17 (IC-v2)

**Proposed interfaces:** IC-01/03/04/09/10. Shared research design: `tr-plugin-ai-safety:research/ai-control-integration-20261217.md` (SHA-256 `f4eb1188083a6fad1fa4992cba21f0324352a68176a0368a95728a4e4e49bf98`).

AU-B01 and signer/recovery G2: exact grant/checkpoint readback, concurrent revocation/restart/partition/rollback checks, explicit trust custody. No live key issuance/rotation. Preserve existing checkboxes and prior receipts; no implementation or closure claimed. Track G0–G5 under existing owner tasks.

## Action Log

| Timestamp (UTC) | Agent | Action | Result and evidence |
| --- | --- | --- | --- |
| 2026-12-02T00:55Z | Codex | Read C1 and findings A-001/A-010. Audited the host router, Auth key store and SSSS 0.14.8 adapter. Recorded requirements and plan before source edits. | Mac mini checkout `meta-harness/route-mx5ev1fr-1-codex` was clean. Baseline `npm test` started in the checkout. Node phase passed 43 tests. |
| 2026-12-02T01:04Z | Codex | Added W5's verified C7 device identity to the W1 audit, requirements, architecture and plan. | W5 will read the ID from Auth middleware after key and device verification. |
| 2026-12-02T01:07Z | Codex | Implemented pairing, scopes, SSSS devices, revocation, the config permission toggle and the C7 Auth projection. Ran the configured plugin compliance command, the suite, the package dry run and focused HTTP regressions. | Baseline passed 43 Node and 346 Vitest tests. The first implementation run passed 43 Node and 354 Vitest tests. The final C7-focused file passed 8 tests. The package dry run includes the device runtime and schema. Code Quality reports that the checkout's valid gate config has no SSSS record, so the declared commands were executed directly. |
| 2026-12-02T01:09Z | Codex | Read the coordinator's SSSS correction and updated the W1 audit, requirements, architecture and plan. | Auth will ship the coordinator's `device.registry.json`. Corrected records use `device:record` and add `revoked_at` on revocation. |
| 2026-12-02T01:11Z | Codex | Shipped the coordinator's registry byte for byte. Validated active and revoked records emitted by Auth with `total-recall ssss validate --file <doc> --extension src/device.registry.json --json`. Ran the focused device regressions, manifest gate and package dry run. | Both records returned `valid:true` with no errors or warnings. All 8 device tests passed. The manifest gate passed and the package includes the registry. An earlier suite overlapped the file rename and one spec attempted to open the former path. Started a fresh full run against the corrected source. |
| 2026-12-02T01:14Z | Codex | Joined the final `npm test` process in the Mac mini checkout and checked the branch for handoff. | Exit 0. Node passed 43 tests. Vitest passed 354 tests across 41 files, including 8 device regressions. Source and documentation are ready for the Metaharness commit on `meta-harness/route-mx5ev1fr-1-codex`. |
| 2026-12-03T22:24Z | Codex | Audited the published surfaces before removing the Auth Research compatibility module. | Core no longer has the queue modules that the Auth shims import. Remove the module and shims at the source, then test and publish the matching release. | Auth owner `4dd5c0e`, staged Core `f0e9493b`, `plugin.json` and the npm pack list. |
- 2026-12-04T05:20Z — Claude (Fable 5.2), Mac mini, direct at Greg's instruction ("auth should never be unavailable either"). AU-CARRIER-LOAD. Finding: Metaharness orchestrate jobs failed with "Decision selection request failed (auth_unavailable)" about 18 seconds after start while the mini ran at load 75 to 95 after a reboot. `secretsPassword()` read the Keychain through `/usr/bin/security` (10 s timeout) and the LaunchAgent through `/usr/bin/plutil` (5 s timeout); a helper that timed out read as "no password", the store reported "Unlock auth", and Decision reported `auth_unavailable`. The same lookups succeed in 0.6 s on an idle shell. Fix: `readTrLaunchAgentPassword` reads an XML plist in process (`xmlLaunchAgentPassword`, EnvironmentVariables dict only) and retries `plutil` only when it never answered; `readKeychainPassword` retries a helper that never answered and treats a real answer as final; `secretsPassword` asks the Keychain again with longer waits only when no file carrier answered. Carrier order and the owner-only checks are unchanged. Verification: `npx vitest run` on secrets-password, secrets-keychain, secrets-carriers, secrets-rekey-keychain, secrets-store: 48 of 48 passed. Not done: full `npm test`; release and install on the other machines. Open: `tr-plugin-decision` still hides the underlying cause behind the `auth_unavailable` code.
| 2026-12-04T08:02:50Z | Codex via Metaharness | Recorded the profile layout baseline and implementation plan. | Candidate verification, review and authorized activation pending. | MH-PROFILE |

## Link Agent Wallet integration — 2026-12-12

- [x] Documented separate Link OAuth ownership and payment-only enrollment.
- [ ] Confirm operator approval and actual granted scopes.
- [ ] Implement and verify Auth-owned Link grant lifecycle and redaction with Stripe adapter. No credentials copied or payment approval granted.

## December 12 — Payments owner implementation and verified Link approval boundary

Architecture decision approved by operator: the new dedicated Payments plugin (tr-plugin-payments / PAYMENTS_PLUGIN) owns provider-independent purchase requests, policy, approval orchestration and operational settlement state. Stripe remains provider-specific Link execution owner, Auth retains grants, Accounting retains evidence/books, AI Models requests replenishment, Automations schedules only explicitly approved policy. This supersedes earlier Stripe-owned orchestration language. Link native authorization is verified on Mac mini. Payments request/quote and provider approval foundation implemented; no merchant checkout execution, live charge, accounting posting or automatic recharge completed.

## December 12 — Auth-owned Link lifecycle and operator-reviewed Accounting evidence

Auth now owns link-status, link-connect and link-disconnect. The native CLI preserves a connected or pending session, requests payment-only enrollment, projects only safe status and validates pairing URL before returning it. Disconnect verifies local session clearing only; remote revocation requires Link Connections. Stripe delegates grant status to Auth. No native token export, duplicate store, or production logout. Focused 4/4 Link tests passed.


## Consolidated Open Tasks (Merged 2026-12-13)

> Merged from archived sibling folders in `docs/projects/archived/consolidated-2026-12-13/` to enforce one active project per repository without losing open tasks.

### From `AUTH_PASSWORD_MIGRATION` (2 open)
- [ ] M-002/M-003. Establish browser-held custody and a supported scoped action contract.
- [ ] M-004. Verify recovery and request authorization for one low-impact pilot once ready.

### From `AUTH_SIGN_IN_RUNBOOK` (1 open)
- [ ] Live identity, ACL, credential and service changes require a separately approved target and plan.

| 2026-12-14T04:51:58.779Z | Antigravity | Thoughtfully merged 3 open task(s) from archived sibling project folders into AUTH_CARD | Verified zero open tasks lost during one-project-per-repo consolidation |
| 2026-12-14T21:14:30Z | Antigravity | Removed `--remove-dead` from the scheduled `secret account-sync` task in `plugin.json` (and updated its intent) so nightly key health checks live-test and alert without auto-deleting stored credentials like `npm_token`. | Verified via `tr-plugin-auth` test suite. |

## FC-02 — external post-quantum event signer prototype (2026-12-15)

- [/] FC-02-AUTH: external signer prototype and signed audit verified with candidate source; installed dependency refusal verified. IPC, independent anchors, cross-process audit, key lifecycle and real deployment remain open.
| 2026-12-16T02:52:11.730Z | Antigravity | FC-02: implemented experimental Auth-owned external ML-DSA-87 signer, separate signed issuance audit, manifest runtime module and permanent regression; updated all five Auth docs | Candidate 2/2 passed; installed 1 passed and candidate-only test skipped by design; no production credential reads/writes or rollout. No IPC or independent rollback anchor yet. | Vitest test/ssss-event-signer.spec.mjs with temporary candidate source alias, removed after run; synthetic encrypted Auth vault cleaned; git diff --check |

### FC-02 — signer audit witness contract

- [/] FC-02-AUTH-WITNESS: exact head and CAS contract implemented; candidate fixture verified. Durable independent witness, IPC, cross-process recovery and rotation remain open.
| 2026-12-16T02:58:25.175Z | Antigravity | FC-02 witness rollback contract, two-instance tests and independent acknowledgement; updated five Auth documents | Candidate 2/2 passed, installed 1 passed 1 skipped pending dependency; no live authority or key changes | Vitest candidate alias removed; disposable secrets cleaned |
| 2026-12-16T03:13:10.016Z | Antigravity | FC-02 tested external signer and witness against actually published and installed SSSS 0.16.0 | 2/2 passed, no skipped tests, no candidate alias required; still synthetic witness and credentials, production isolation and independent witness outstanding | Vitest test/ssss-event-signer.spec.mjs; resolved @gregiteen/ssss-cli 0.16.0 |
| 2026-12-16T03:18:27.156Z | Antigravity | Commander direct MCP: verify strict Auth host integration | External staged mount adapter requires requireAuthenticated, not open-local middleware; actual Auth plugin tested with isolated synthetic credentials; production Auth and Total Recall sources unchanged | 2/2 mount integration tests passed; no live credential access or deployment |
| 2026-12-16T03:19:46.950Z | Antigravity | Commander direct MCP: owner consent browser interface | Staged protected consent UI uses existing Auth passkey step-up routes and explicit owner approval; production host unchanged | 3 new consent-page tests pass; physical passkey and live deployment pending |
| 2026-12-16T03:21:09.177Z | Antigravity | Commander direct MCP: integrated cloud release candidate | Issuer, registry, MCP and strict Auth mount composed; cloud candidate 85a9240cd85cf974 staged without public exposure or service activation | 2 composition tests passed; pinned cloud install and module import verified; production Auth host mode and owner approval pending |
| 2026-12-16T03:22:20.378Z | Antigravity | Release Auth 1.3.16: post-quantum external signer and witness contract, pinned SSSS 0.16.0; exclude unrelated access-key edits | Full worktree tests 48 node + 403 Vitest passed, targeted signing tests rerun on release metadata; no live key modifications or activation | Plugin check; npm test /tmp/ssss-016-auth-owner-test.log; targeted published-dependency signer spec |
| 2026-12-16T03:22:56.350Z | Antigravity | Commander migration: verify live Auth and HTTPS prerequisites | Actual POST step-up routes return 401; password configured; zero passkeys; candidate hostname not mapped to cloud. Added fail-closed readiness check. | Three deployment readiness tests passed; no ingress or credential mutations |
| 2026-12-16T03:24:12.508Z | Antigravity | Commander direct MCP: provision dedicated DNS record | Domains plugin created single parent-zone A record commander-direct; registrar readback matches existing cloud origin; authoritative DNS not yet verified | Registrar record present; existing Commander service retained; no TLS issuance or public MCP activation |
| 2026-12-16T03:25:07.984Z | Antigravity | Commander migration: dedicated HTTPS origin verified | Dedicated DNS resolves on both authoritative nameservers; free certificate issued; isolated HTTP/HTTPS nginx vhost active with default-deny 404 responses | nginx -t passed; public origin pinned TLS and loopback SNI both verified; initial reload transient resolved; no public MCP or Auth routing |
| 2026-12-16T03:26:01.973Z | ChatGPT | Added Auth-owned pinned ML-DSA-87 speech approval signer runtime with narrow policy checks and audited credential lookup | 3/3 targeted tests and actual cross-owner verification passed; no production key access or creation, full Auth suite pending; all five docs updated | 3/3 targeted tests and actual cross-owner verification passed; no production key access or creation, full Auth suite pending; all five docs updated |
| 2026-12-16T03:30:01.705Z | ChatGPT | Completed full Auth regression after speech signer and verified installed native owner integration with EDDIE | 454/454 tests; Node 51/51 and Vitest 403/403; native owner acceptance passed twice, no production key or grant changes | 454/454 tests; Node 51/51 and Vitest 403/403; native owner acceptance passed twice, no production key or grant changes |
| 2026-12-16T03:32:41.861Z | ChatGPT | Hardened media signing private key exclusion from generic dotenv/deploy projection | 37/37 focused Auth tests passed; no key provisioned; remaining custody path review pending | 37/37 focused Auth tests passed; no key provisioned; remaining custody path review pending |
| 2026-12-16T03:44:47.469Z | Antigravity | Commander direct MCP: verified host router integration | Dedicated-origin router and SDK-compatible protocol staged; verified existing cloud guarded-router support; no activation | 56/56 total regression tests passed; cloud module import verified; production Auth provisioning and owner authorization remain |
| 2026-12-16T03:46:05.605Z | Antigravity | Commander direct MCP: validate official ChatGPT client identity | Exact public client metadata validated; signed client assertions only; arbitrary client discovery disabled; new release staged | 2 new tests; issuer suite 28/28; live public metadata fetch; production token exchange pending |
| 2026-12-16T03:48:09.223Z | Antigravity | Commander direct MCP: provision issuer credentials through Auth | Three new issuer credentials created and securely projected via dedicated Auth remote target; existing gateway credential unchanged | 3/3 remote fingerprint matches, zero unexpected keys, 0700 directory and 0600 file; gateway compatibility regression passes; service disabled |
| 2026-12-16T03:49:10.361Z | Antigravity | Commander direct MCP: account eligibility gate | Direct custom MCP creation documented for eligible workspace plans; Sites supports personal plans. Pause direct cutover pending verified eligibility; retain existing connector. | Official OpenAI documentation reviewed 2026-12-15; live bridge status and HTTPS default-deny checked; no service or credential changes |
| 2026-12-16T03:51:32.731Z | Antigravity | Commander reliability: public HTTPS gateway diagnostics | Existing watchdog now independently records anonymous TLS gateway reachability; no new job or service restart; direct migration remains disabled | 25/25 bridge tests passed; live public route returned expected 401; Sites worker patch still unpublished |
| 2026-12-16T03:52:33.386Z | Antigravity | Commander Sites: prepare reviewed release handoff | Existing Sites patch packaged; documented supported editor and publish workflow; no CLI/tool publication capability available | Build, 8 hosted tests and patch reverse-check passed; automatic public health probe verified; live publication outstanding |
| 2026-12-16T03:56:31.432Z | ChatGPT | Phone approval signer scope and implementation plan | Reuse Auth custody pattern for dedicated ML-DSA-87 Phone signer; exact approval fields, pinned key, verified principal, literal scope and owner authorization. No generic signing endpoint or real key provisioning. | Auth preflight ready; inspected speech signer, profile grants, runtime manifest and Node crypto documentation. |
| 2026-12-16T03:57:29.776Z | ChatGPT | Implement dedicated Phone approval signer and custody exclusion | Auth owner runtime module uses pinned ML-DSA-87, exact approved fields, explicit phone:approve scope, trusted host authorization, and key revalidation; prevents generic secret projection. Updated four project documents. No real key, grant, dial or release. | Focused Phone and speech signer tests 6/6 passed. Full Auth regression started, final result pending. |
| 2026-12-16T04:00:03.250Z | ChatGPT | Record full Auth regression and Phone cross-owner integration | Auth signer source integrated in Phone owner via active module loader contract. Production key and grants remain unprovisioned. | Full Auth Node 54/54 and Vitest 404/404 exit 0; Phone cross-owner actual signer fixture 1/1. |
| 2026-12-16T05:15:02.650Z | ChatGPT | Verify final SSSS 0.17.0 owner regression | 54 Node tests and 404 Vitest tests passed; 458 total. Owner source currently 1.3.16 with unpublished additional phone/speech signer changes. | Isolated /private/tmp/tr-017-final-owners-gaQJp2/auth/result.log exit 0. No live credentials, grants, calls or release. |
| 2026-12-17T09:48:01.536Z | Antigravity | Add generic manual credential entry to Auth Home and authenticated create-only route; preserve existing permission checks | Focused route and panel tests passed 2/2 on disposable fixtures; duplicate sequential create returns 409; dashboard deployment pending | Focused route and panel tests passed 2/2 on disposable fixtures; duplicate sequential create returns 409; dashboard deployment pending |
| 2026-12-17T10:40:08.404Z | Antigravity | Committed bcd4aa8: atomic create-only and encrypted-store revision fencing across normal sync/async gateway commits. | Preflight exit 0. Baseline concurrent test reproduced duplicate success. Corrected four focused suites 32 pass, sync mock 2 pass, grant 11 pass, login sync/signer 40 pass, merge/single-store 14 pass = 99 distinct passing tests. Ten initial grant fixture failures were unversioned reset attempts, corrected and rerun. Concurrent HTTP 201/409, stale writes refused. Other concurrent owner changes preserved. Full owner gate, Core projection and explicit rekey/legacy compatibility pending. No live credentials, publish, deployment or MetaHarness. | Preflight exit 0. Baseline concurrent test reproduced duplicate success. Corrected four focused suites 32 pass, sync mock 2 pass, grant 11 pass, login sync/signer 40 pass, merge/single-store 14 pass = 99 distinct passing tests. Ten initial grant fixture failures were unversioned reset attempts, corrected and rerun. Concurrent HTTP 201/409, stale writes refused. Other concurrent owner changes preserved. Full owner gate, Core projection and explicit rekey/legacy compatibility pending. No live credentials, publish, deployment or MetaHarness. |
| 2026-12-17T10:52:42.907Z | Antigravity | Committed c0ac874: serialize rekey with normal encrypted commits and bind snapshots to original carrier. | Preflight exit 0. Baseline competing rekey test failed (both success); final five suites 44/44 exit 0, 28.65s. Competing rekeys, ordinary stale writer, wrong-carrier snapshot, retired ciphertext restore, fresh write, Keychain rollback, session and OAuth tests pass. Synthetic stores only. No live rekey, publication or deployment. Full owner and Core frozen gates, crash recovery and legacy compatibility remain unqualified. | Preflight exit 0. Baseline competing rekey test failed (both success); final five suites 44/44 exit 0, 28.65s. Competing rekeys, ordinary stale writer, wrong-carrier snapshot, retired ciphertext restore, fresh write, Keychain rollback, session and OAuth tests pass. Synthetic stores only. No live rekey, publication or deployment. Full owner and Core frozen gates, crash recovery and legacy compatibility remain unqualified. |
| 2026-12-17T10:58:55.131Z | Antigravity | Full Auth gate and package verification after c0ac874 | Receipt 706db504-9102-4b07-b3fd-3e06e5575147, 2/2 gates, 462/462 tests, zero findings, cleanSource:false, no tracked source drift. Pack 99 entries, expected lock/worker/rekey files present. Scoped Core sync zero drift. No live rotation or deploy. | Receipt 706db504-9102-4b07-b3fd-3e06e5575147, 2/2 gates, 462/462 tests, zero findings, cleanSource:false, no tracked source drift. Pack 99 entries, expected lock/worker/rekey files present. Scoped Core sync zero drift. No live rotation or deploy. |
| 2026-12-17T12:30:36.881Z | ChatGPT | Refine existing five owner documents with research-backed IC-v2 cross-owner interfaces and gates | IC-01/03/04/09/10; design SHA-256 f4eb1188083a6fad1fa4992cba21f0324352a68176a0368a95728a4e4e49bf98; task statuses preserved, no runtime/dispatch/deploy | Documentation readback and scoped diff check; not implementation acceptance |
| 2026-12-17T13:28:11.184Z | Antigravity | Design isolated delegated household voice grant ledger | Cloud OAuth absent; reviewed existing native profile ledger. Four docs updated; no new production identity or grant. | Cloud OAuth absent; reviewed existing native profile ledger. Four docs updated; no new production identity or grant. |
| 2026-12-17T13:28:44.616Z | Antigravity | Implement delegated voice grant ledger | Native isolated ledger scope/issuer/tenant/subject and expiry/revocation test 1/1 passed; dashboard and PAT authority reject delegated profile. No production grants issued. | Native isolated ledger scope/issuer/tenant/subject and expiry/revocation test 1/1 passed; dashboard and PAT authority reject delegated profile. No production grants issued. |
| 2026-12-17T14:41:47.394Z | Antigravity | Qualify combined Auth 1.3.17 release | First full gate: 55/55 Node, 407/408 Vitest; missing plugin-state-store worker file in a single case. File restored, affected custody file reran 20/20. Concurrent dependency refresh suspected, not proven. Preserve all runtime security and Home changes; exclude generated surfaces. Version metadata updated. | First full gate: 55/55 Node, 407/408 Vitest; missing plugin-state-store worker file in a single case. File restored, affected custody file reran 20/20. Concurrent dependency refresh suspected, not proven. Preserve all runtime security and Home changes; exclude generated surfaces. Version metadata updated. |
| 2026-12-17T14:47:55.115Z | Antigravity | Publish and propagate Auth 1.3.17 | Committed cd6b2393dc33089d66e36efd77075df074c9b433; npm test exit 0: 55 Node plus 408 Vitest, compliance passed. Private origin main pushed successfully. Independent cloud plugin info valid 1.3.17 and profile-grants SHA256 matches local d4a3d488500ee19714148b7b6b300a9c5e72b4edf53c6f3554ccf900af452be7; Auth status exit 0 and Family Hub healthy with 80 documents. No grant issued or credential mutation. | Committed cd6b2393dc33089d66e36efd77075df074c9b433; npm test exit 0: 55 Node plus 408 Vitest, compliance passed. Private origin main pushed successfully. Independent cloud plugin info valid 1.3.17 and profile-grants SHA256 matches local d4a3d488500ee19714148b7b6b300a9c5e72b4edf53c6f3554ccf900af452be7; Auth status exit 0 and Family Hub healthy with 80 documents. No grant issued or credential mutation. |
| 2026-12-17T21:25:27.052Z | Chat | Implement isolated Auth checkpoint witness signing custody and transactional rekey inclusion | 2/2 signer and released SSSS integration tests plus 47/47 Mesh, rekey and projection regressions passed; wildcard Mesh key request returns 404, explicit environment export omits key, duplicate enrollment denied, rekey preserves public key. Plugin compliance passed. Production enrollment not yet performed. | 2/2 signer and released SSSS integration tests plus 47/47 Mesh, rekey and projection regressions passed; wildcard Mesh key request returns 404, explicit environment export omits key, duplicate enrollment denied, rekey preserves public key. Plugin compliance passed. Production enrollment not yet performed. |
| 2026-12-17T21:31:06.835Z | Chat | Prepare Auth 1.3.18 with published SSSS 0.18.0, repair project skill and scaffold | Prior 845b0a6 full 2/2 gates passed; dependency install changed two packages, project engine/skill/scaffold verified 0.18.0, targeted signer 2/2 passed again. New clean-source release gate required. | Prior 845b0a6 full 2/2 gates passed; dependency install changed two packages, project engine/skill/scaffold verified 0.18.0, targeted signer 2/2 passed again. New clean-source release gate required. |
| 2026-12-17T21:37:29.169Z | Chat | Publish Auth 1.3.18 release to GitHub and Store | Clean 2/2 full gate 9bd1290, GitHub verified, local Store locked and shared, cloud installed manifest 1.3.18 and matching package hash verified; post-install completion and daemon runtime activation still separate. | Clean 2/2 full gate 9bd1290, GitHub verified, local Store locked and shared, cloud installed manifest 1.3.18 and matching package hash verified; post-install completion and daemon runtime activation still separate. |
| 2026-12-17T22:29:21.074Z | Antigravity | AU-B09: add explicit Auth follower sync, repair HTTP leader port, refresh canonical skill registration | 18/18 focused grants and route tests; plugin compliance passed; targeted cloud server restart after stale router; Auth 1.3.19 candidate; full qualification pending | 18/18 focused grants and route tests; plugin compliance passed; targeted cloud server restart after stale router; Auth 1.3.19 candidate; full qualification pending |
| 2026-12-17T22:35:58.463Z | Antigravity | AU-B09: publish Auth 1.3.19 and verify MacBook scoped credential sync and Cloudroom readiness | Clean full gate 82bf2c9e-72f6-40ca-814c-4bf17a252005, 2/2 gates, zero findings, commit 3c47e9ed176ba0c8c758fa3c4fc101e0d1e427f6; private Git push and immutable Store publish succeeded; MacBook install wrapper timed out but independent readback verified exact pinned commit and SHA256 6f42943d603cc6a33364ae9941356c378a2c25626105a7ebe96e6a1faf57170b; sync 3 granted 2 updated 0 removed, cloudroom status and workspace-check exit 0. No credential values output, daemon not activated. | Clean full gate 82bf2c9e-72f6-40ca-814c-4bf17a252005, 2/2 gates, zero findings, commit 3c47e9ed176ba0c8c758fa3c4fc101e0d1e427f6; private Git push and immutable Store publish succeeded; MacBook install wrapper timed out but independent readback verified exact pinned commit and SHA256 6f42943d603cc6a33364ae9941356c378a2c25626105a7ebe96e6a1faf57170b; sync 3 granted 2 updated 0 removed, cloudroom status and workspace-check exit 0. No credential values output, daemon not activated. |
| 2026-12-17T23:27:43.877Z | Antigravity | Implement Auth native staged service credential custody | 3 unit tests and 9 isolated native custody/key-store tests passed. Fixed fixture initialization after initial fail-closed uninitialized-store result. Pending keys cannot authenticate; encrypted create-only readback and current issuer permit activation; revocation prevents reactivation. No live credential issued. Verified operator approval required; no agent-facing issuance route. | 3 unit tests and 9 isolated native custody/key-store tests passed. Fixed fixture initialization after initial fail-closed uninitialized-store result. Pending keys cannot authenticate; encrypted create-only readback and current issuer permit activation; revocation prevents reactivation. No live credential issued. Verified operator approval required; no agent-facing issuance route. |
| 2026-12-17T23:33:00.469Z | Antigravity | Resume Eddie activation; qualify and version Auth native service custody 1.3.20 | Existing full gate 5209db1f-b298-44b4-a44c-fefb863467de passed both gates, zero findings; release metadata bumped from already-published 1.3.19; clean committed gate and independent production administrative approval remain required. | Existing full gate 5209db1f-b298-44b4-a44c-fefb863467de passed both gates, zero findings; release metadata bumped from already-published 1.3.19; clean committed gate and independent production administrative approval remain required. |
| 2026-12-17T23:38:33.898Z | Antigravity | Publish and install Auth 1.3.20 service credential custody for Eddie | Clean full gate 5195da49-1dd6-4f7d-846b-8c314ed5b3ae, 2/2 exit 0 zero findings, exact ef0d63d7c72e3570d41a8336063aec46b98f6942. Private GitHub push and immutable Store publish+share passed. Independent cloud info valid 1.3.20 SHA256 66a56957b2844e7c8499311b9d92d501a21953d0dc5efe5a27fba2668ddfc3e7 matches local. No credential issued or administrative approval fabricated. | Clean full gate 5195da49-1dd6-4f7d-846b-8c314ed5b3ae, 2/2 exit 0 zero findings, exact ef0d63d7c72e3570d41a8336063aec46b98f6942. Private GitHub push and immutable Store publish+share passed. Independent cloud info valid 1.3.20 SHA256 66a56957b2844e7c8499311b9d92d501a21953d0dc5efe5a27fba2668ddfc3e7 matches local. No credential issued or administrative approval fabricated. |
| 2026-12-21T04:15:29.075Z | Antigravity | Fixed secret account-sync hang (exit 124) in src/provider-account-sync.mjs: isolated concurrent probeStatuses with AsyncLocalStorage, added bounded concurrency (default 6), per-key timeout (25s), overall deadline budget (180s), and explicit timed_out/timed_out_keys diagnostics. Added concurrent status-isolation and keyTimeoutMs regression test in test/core-provider-account-sync.spec.mjs. | total-recall code-quality test: 46/46 Vitest files, 415/415 pass (0 fail, 145.29s) | total-recall code-quality test: 46/46 Vitest files, 415/415 pass (0 fail, 145.29s) |
| 2026-12-21T05:59:09.446Z | Antigravity | Committed clean total-recall-brain 3.52.41 pin bump (package.json, package-lock.json). | 46/46 Vitest files (415/415 tests) passed earlier in this session. | 46/46 Vitest files (415/415 tests) passed earlier in this session. |
| 2026-12-21T19:50:27.934Z | Antigravity | Release auth 1.3.21: unref raceWithTimeout timer in provider-account-sync.mjs so timed-out probes do not hold event loop open | plugin-check ok=true (0 errors/warnings); core-provider-account-sync.spec.mjs 8/8 pass | plugin-check ok=true (0 errors/warnings); core-provider-account-sync.spec.mjs 8/8 pass |
