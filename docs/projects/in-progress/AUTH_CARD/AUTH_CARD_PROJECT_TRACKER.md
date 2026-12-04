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

## AU-CODEX-01 — Codex ChatGPT login from mesh Auth

- [x] Audit, PRD, architecture and plan recorded before source changes. The Codex refresh trigger was verified against openai/codex `0f5e7be1` (`codex-rs/login/src/auth/manager.rs`): the access-token `exp` must be within 5 minutes, with the 8-day `last_refresh` rule only as a fallback.
- [x] `src/codex-login.mjs`: parse, order, per-home projection (atomic, 0600, keyring refused, other accounts kept), leader refresh trigger (3 days before `exp`) and Codex's refresh grant.
- [x] `secrets-sync.mjs`: projection in `projectLogins`, follower write-back through the leader's `codex-login accept`, leader `refreshStoredCodexLogin`, `syncCodexLogin`, status (`--nodes`), adopt, extra homes.
- [x] CLI `auth secret codex-login …` and `auth agent codex-login …`. Manifest task `secret codex-login sync` every 30 minutes on each node, because core runs `syncLoop` only on followers. Version 1.3.11.
- [x] Global memory decisions-0c992fb0 corrected through `total-recall edit --global`.
- [x] Verify that provider and transport failures cannot put credential-bearing error text in diagnostics or the audit ledger.
- [x] Verify that Auth's leader refresh and Codex write-back serialize across processes using an isolated encrypted store.
- [x] Focused Auth projection and grant specs on the Mac mini
- [x] Configured fast gate on the Mac mini
- [x] Complete `npm test` on the Mac mini
- [ ] Release 1.3.11 with Cloudroom as one release, then install on every node and run `daemon ensure --restart`
- [ ] Live: `codex-login adopt --yes` on the Mac mini; `mesh grants add` codex_auth_json for every node; `codex-login home-add /home/cloudroom-agent/.codex` on the cloud node; `codex-login status --nodes`; `codex login status` as cloudroom-agent; the Mac mini's Codex still works

| Timestamp (UTC) | Agent | Action | Result and evidence |
| --- | --- | --- | --- |
| 2026-12-04T21:45Z | Claude Code (Opus 5.5), Mac mini worktree `meta-harness/route-mx9i2af8-886a571d-1-claude` | AU-CODEX-01: docs, source, tests, memory correction | Tests are recorded below. This session was limited to the tr-plugin-auth checkout with no commit, so Cloudroom Part B, the release and the live mesh steps did not run here. |
| 2026-12-04T21:45:49Z | Codex | Reviewed Auth candidate `fb47329` on the Mac mini and documented the credential diagnostics and serialization findings before source changes. | The assigned checkout contains Auth. Read back global memory `decisions-0c992fb0` through Total Recall and confirmed the correction is already present. The fast gate is plugin compliance. |
| 2026-12-04T21:49:01Z | Codex | Hardened refresh and write-back diagnostics. Ran five focused specs on the Mac mini with isolated fixtures and checked the project audit. | The first run had 86 passes and one regression assertion that selected an older ledger entry. With that assertion corrected, all 87 tests passed, exit 0. Removed the run fixtures. `check-audit.mjs` accepted `AUTH_CARD` and exited 1 for pre-existing sections missing from `AUTH_PASSWORD_MIGRATION` and `AUTH_SIGN_IN_RUNBOOK`. The fast runner initially exited 3 because a live Core gate held the shared lock. |
| 2026-12-04T21:50:52Z | Codex | Confirmed the refresh-trigger source lines at the pinned Codex revision, reran the fast gate, and checked the working diff. | `git diff --check` passed. The fast gate exited 3 again while Core's test process held the shared lock. The full suite, Cloudroom parity, joint release, and live mesh checks remain open. Changes remain in the assigned Auth checkout for the landing harness. |
| 2026-12-04T21:56:04Z | Codex | Ran the full gate for saved revision `80cd238` on the Mac mini. | Gate receipt `c355a60f-f1da-4c41-8d38-45b4d26819e5` exited 2. Plugin compliance found that the bundled Auth skill still declares 1.3.10 while the manifest declares 1.3.11. Align the skill with the candidate. The host-load monitor stopped the test gate after 130 seconds. |
| 2026-12-04T22:01:35Z | Codex | Aligned the bundled Auth skill with 1.3.11 and reran the gates on the Mac mini. | Fast gate `dde47e52-21c7-4f19-8d74-ff90c5c7ebac` exited 0. Full gate `ca2eaf9c-0053-42a4-b371-b6602f2d9ab9` passed plugin compliance and all 43 Node tests. Its monitor stopped Vitest under sustained host overload, so the full gate exited 2 and remains open. Removed the retry's isolated fixture directory. |
| 2026-12-04T22:31Z | Codex | Inspected resumed revision `db418a7` and documented the shared store lock and cross-process verification before source changes. | The saved candidate still performed the read and conditional write separately. The Mac mini load had dropped below the previous gate's stop threshold. |
| 2026-12-04T22:34:07Z | Codex | Added and tested the shared Auth lock for Codex refresh and write-back. | Mac mini focused run exited 0 with 88 tests. The independent write-back process rejected the older login, the overlapping refresh rechecked the deadline, and the test observed one exchange. The first full-gate attempt exited 3 while a live Metaharness gate held the shared lock. |
| 2026-12-04T22:36:55Z | Codex | Rechecked the manual-versus-scheduled case, the Cloudroom candidate, and live sign-in status. | The final Auth focused run passed 88 tests, and the Cloudroom focused run passed seven. Removed the isolated Auth fixtures. `codex login status` confirmed the Mac mini's sign-in, and Cloudroom Core reported Codex disconnected with 51 measured parity differences. The audit checker accepted AUTH_CARD and reported the two existing unrelated audit gaps. |
| 2026-12-04T22:39:50Z | Codex | Joined full Auth gate `d5175543-8ccb-4b2b-bf07-96cbe05c302e` and inspected the raw test log. | Plugin compliance and all 43 Node tests passed. Vitest passed 394 of 398 and exited 1. The fixture directory I set under the Auth checkout triggered the protective export guard in four existing tests. Removed those fixtures and started a targeted rerun with a disposable directory outside the checkout. |
| 2026-12-04T22:40:47Z | Codex | Joined the corrected fixture rerun and rechecked the installed Cloudroom CLI entry. | Both affected files passed, 20 tests, exit 0. Removed the disposable directory. `total-recall cloudroom parity --json` reported 51 differences with no incomplete measurements and Codex disconnected, exit 1. The Cloudroom gate attempt exited 3 after another Metaharness gate acquired the shared lock. |
| 2026-12-04T22:45:34Z | Codex | Joined the corrected full Auth gate `17682651-0179-4de3-9c36-e944719a14ac`, read the raw log, and removed the external fixture directory. | Plugin compliance, all 43 Node tests and all 398 Vitest tests passed, exit 0. A read-only policy check on the pinned leader found three grants, with no explicit Codex login grant, full-store wildcard or Cloudroom agent user selector. No grants were changed. |
