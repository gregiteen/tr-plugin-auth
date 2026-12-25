# AUTH_CARD — Audit

## AU-B09 — daemon-independent grant sync

Cloud Auth 1.3.18 router installed after the server loaded; the Core router guard returned HTTP 503. Targeted server restart restored the running service. MacBook 1.3.15 has its daemon intentionally disabled, so its new grants do not populate its store. The existing trigger-pull route also discards the pinned leader port.

## Cross-owner AI control integration — 2026-12-17 (IC-v2)

**Proposed interfaces:** IC-01/03/04/09/10. Shared research design: `tr-plugin-ai-safety:research/ai-control-integration-20261217.md` (SHA-256 `f4eb1188083a6fad1fa4992cba21f0324352a68176a0368a95728a4e4e49bf98`).

Existing signer/witness and rekey owner tests are scoped; latest recorded 462/462 gate dirty source, not independent deployed witness acceptance.


> **Project Prefix**: `AUTH_CARD`
> **Kanban State**: 🏗️ In Progress
> **Author**: Antigravity
> **Date**: 2026-10-25
> **Audit Status**: Complete
> **Audited commit**: 4cbcfdf117aa5ff52b75a133d8383833b37bc9d9

---

## Process note
None. Audit is authored first before any subsequent documents or code changes.

## 1. Scope and method
- **Request being audited for:** Validate and document the bespoke `<tr-auth-card>` interface. Confirm elimination of card engine wrappers, verify fail-closed token resolution, ensure touch target accessibility, and check validator status.
- **Repositories / paths in scope:** `/Users/gregoryiteen/github/tr-plugin-auth/ui/card.js`, `/Users/gregoryiteen/github/tr-plugin-auth/ui/DESIGN.md`, `/Users/gregoryiteen/github/tr-plugin-auth/test/card-logic.test.mjs`.
- **Out of scope:** Cryptographic core primitives (`src/core/crypto.mjs`, WebAuthn ceremony handling).
- **Audit method:** Full source reading, AST pattern search, unit test suite execution, and `record.mjs` validator analysis.

## 2. Inventory
| Area | Path | Size | Authored / generated | Tracked in git |
|---|---|---|---|---|
| Card Component | `ui/card.js` | 26.4 KB | Authored | Tracked |
| Design Tokens | `ui/DESIGN.md` | 3.4 KB | Authored | Tracked |
| Plugin Manifest | `plugin.json` | 7.6 KB | Authored | Tracked |
| CLI Runtime | `cli.mjs` | 22.7 KB | Authored | Tracked |
| Card Logic Tests | `test/card-logic.test.mjs` | 2.1 KB | Authored | Tracked |

- **Entry points:** `cli.mjs` (CLI command), `ui/card.js` (Web Component `<tr-auth-card>`).
- **Tracked but should not be:** None.

## 3. Runtime surface
### Routes / commands
| Route or command | Method | Who can call it | File:line | Notes |
|---|---|---|---|---|
| `status` | CLI | Operator / UI | `cli.mjs:70` | Enclave status and passkey summary |
| `audit` | CLI | Operator / UI | `cli.mjs:110` | Full authentication and session audit |
| `secret list` | CLI | Operator / UI | `cli.mjs:320` | Secret metadata inventory |
| `google status` | CLI | Operator / UI | `cli.mjs:180` | OAuth identity and token freshness |

### Scheduled jobs and background processes
The owner manifest declares no scheduled job. OAuth refresh is an explicit CLI or scoped server operation. Shared daemon and mesh projections require separate runtime evidence.

### Environment variables
None ambient. Secrets resolve strictly through encrypted local stores.

## 4. Data and state
| State | Location | Format | Writer | Personal data? | Deployed / synced? |
|---|---|---|---|---|---|
| Enclave Store | `~/.agent/skills/total-recall/config/secrets.enc` | Encrypted JSON | Auth CLI | No | Mesh-synced |
| Passkey Records | `data/auth/passkeys.json` | JSON | Ceremony handler | Operator credential | Local only |

## 5. Integrations
| Service | Account / credential | Where the credential comes from | Used at |
|---|---|---|---|
| Google OAuth | Client ID and Secret | Enclave secrets store | OAuth identity bridge |
| WebAuthn FIDO2 | Hardware Authenticators | Local security keys | Operator authentication |

## 6. Security and privacy
- **Authentication:** WebAuthn biometric FIDO2 hardware tokens and session cookies.
- **Redaction:** Secrets CLI never exposes plain values to stdout or logs.

## 7. Standing-rule conflicts
| Rule (source) | Conflict found | Evidence | Finding |
|---|---|---|---|
| None | Zero standing rule conflicts observed | `record.mjs` | Clean |

## 8. Quality baseline
- **Host and command:** Mac mini (`darwin-arm64`), `node --test test/card-logic.test.mjs`.
- **Result:** 4 tests pass in 67ms.
- **Record Validator:** 25 passed, 0 failed, 1 warning (scaffold warning only, zero card warnings).

## 9. Debt and dead code
The interface is clean and completely bespoke. No dead code or legacy CardEngine references exist.

## 10. Deploy and operations
- Shipped via npm (`tr-plugin-auth`).
- Releasing UI updates carries zero runtime breaking risk for CLI callers.

## 11. Content and product fit
Card face provides genuine access management controls across Passkeys, Google OAuth, Secrets Enclave, and Audit & Sessions without decorative elements.

## 12. Findings register
| ID | Severity | Finding | Evidence | Impact | Recommendation | Disposition |
|---|---|---|---|---|---|---|
| A-001 | Low | Project management documentation suite uninitialized | `docs/` missing | Tracking gap | Author 5-file project documentation set | fix in this project |

## 13. Impact on the requested change
Authoring the required 5-file project set ensures full documentation compliance across the bundled plugin fleet.

## 14. Decisions
| Question | Recommended default | Answer |
|---|---|---|
| Maintain four-screen enclave model? | Yes, Passkeys/Google/Secrets/Sessions represent authentic operational workflows | Adopted |

## Completion checklist
- [x] All sections completed without omissions
- [x] Baseline test results recorded
- [x] Preposition rule verified across all sentences

## Auth CLI and runtime acceptance — 2026-11-05

Current Mac mini baseline from a disposable copy of the working source (base `434bea5` with local changes) and already installed dependencies. `npm test` exited 0. 44 Node tests and 224 Vitest tests passed. Installed-host, hardware and provider receipts remain separate.

**AU-B01 (P1)**. The auth owner manifest declares `cli.mjs`, auth/session/key/credential runtime modules and the secrets runtime router, with no scheduled job or separable capability. The original card audit's Google refresh daemon description is unsupported by this manifest. `cli.mjs:152–203` and `src/routes/auth.mjs:143–156` expose explicit Google account actions. Shared mesh credential projections and daemon placement require their own evidence.

**AU-B02 (P1)**. Distinguish configured inventory from verified login. `src/host-secrets-store.mjs:10–18` selects one machine store. `src/routes/auth.mjs:32–33` restricts password changes, and `src/routes/webauthn.mjs:30–62` restricts registration and verifies a challenge. The owner tests cover controlled cases. Physical passkeys, browser-bound OAuth, prior-session invalidation and a restricted-key round trip through the selected installed host are still separate acceptance checks.

Current references reviewed on November 5. [W3C WebAuthn](https://www.w3.org/TR/webauthn-3/) and [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect).
The follow-up source trace found that Google sign-in accepted any verified account when its allowlist was empty, and `config:write` PATs could change the dashboard password. Google discovery also used the caller's project brain and reported availability with only a client ID. Google identity verification and dashboard authorization are separate controls. [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect), [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).

**AU-B03 (P2)**. A stored key could not be revoked through this plugin when its provider has no key-management API: `provider-keys --revoke` needs one, and DigitalOcean declares none. `secret revoke` adds the case where a token ends itself, declared per provider in `rotation.self_revoke`. Only a 401 from the provider counts as proof, and DigitalOcean documents its endpoint for OAuth tokens and is silent on personal tokens, so a refusal is reported and the store entry stays. [DigitalOcean OAuth API](https://docs.digitalocean.com/reference/api/oauth/).

**AU-B04 (P1)**. The mesh sync silently undid an operator's `gh` login. `projectGithubLogin` (`src/login-projections.mjs`) replaced the `gh` token whenever it differed from `github_token`, and `syncLoop` runs it about every 77 seconds. On 2026-11-07 Greg ran `gh auth refresh -h github.com -s workflow`; `gh` reported success, the audit log shows `login_projection github_token -> gh mesh-sync` at 05:48:44Z and again at 05:53:52Z, and both grants were lost with no notice. Each one cost a browser approval. The stored token's scopes are `gist, read:org, repo`, and a value comparison alone cannot tell a rotation in the store from a change made in `gh`.

Related finding: a key rotated on a follower is overwritten by the leader's value on the next sync (`syncGrantedSecrets`), so saving a `gh` token into the local store on the Mac mini would also be undone. Only the leader's store reaches the mesh.

Verified 2026-11-07 against current documentation and live `gh` 2.89.0 (cloud has 2.46.0): `gh auth refresh --scopes` adds scopes and `--remove-scopes` removes them, with `repo`, `read:org` and `gist` as the minimum ([gh auth refresh](https://cli.github.com/manual/gh_auth_refresh), [gh auth login](https://cli.github.com/manual/gh_auth_login)). `GH_TOKEN` outranks stored credentials ([gh environment](https://cli.github.com/manual/gh_help_environment)). `workflow` grants adding and updating Actions workflow files, and `X-OAuth-Scopes` lists a token's scopes ([OAuth scopes](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps)). `gh api --include user` shows `HTTP/2.0 401` on stdout for a rejected token and prints nothing on stdout when offline, so it separates the two without matching error text and works on both versions. `POST /credentials/revoke` accepts `gho_` tokens, must be unauthenticated, and answers 202; its page does not say whether only the submitted token ends or the whole grant ([revoke credentials](https://docs.github.com/en/rest/credentials/revoke)). A single OAuth token cannot otherwise be deleted without the app's client secret ([OAuth apps API](https://docs.github.com/en/rest/apps/oauth-applications)).

**AU-B05 (P0, incident)**. While checking `gh`'s "no login" message on 2026-11-07, an agent ran `gh auth token` with an empty `GH_CONFIG_DIR`, expecting an error. On macOS `gh` read the keychain anyway and printed the live token into the session transcript. Its fingerprint matches `github_token` (`f35099fe1e40`), so the mesh-wide token needs rotating and revoking. The value is not recorded anywhere in this project.

Two `workflow`-scoped tokens from the overwritten refreshes (about 05:48Z and 05:53Z) also remain valid at GitHub, with their values gone from the keychain. They were never printed, but they cannot be ended individually: `POST /credentials/revoke` needs the value, and the single-token API needs the app's client secret. Only revoking the GitHub CLI app ends them, and it ends every other `gh` token too. None of the six deploy env files on cloud holds `GITHUB_TOKEN`, `GH_TOKEN` or `github_token` (name search, no values). Environments captured by process managers were not checked.

## AU-B06 Native Auth Home and portable blocks

The 1.2.9 owner declares 11 CLI operations and ships a legacy card and browser panel. There is no declared Home, root design or portable block. The candidate host gives native elements an authenticated command bridge in an opaque frame. The legacy panel calls Auth routes directly and needs browser WebAuthn APIs, so its enrollment and OAuth flows cannot operate from that frame.

The existing `status`, `session` and `audit` commands supply the native Home's local readiness and baseline audit. A failing baseline uses a nonzero exit with structured output. Sign-in and enrollment require the existing browser origin and its credential ceremonies. The owner terminal handles credential changes, rotation and one-time outputs. The `key` operation declares sensitive output. `secret get` can also emit a value, so its parent operation requires the same classification.

The card module is referenced only by the retired card declaration and card tests. The separate account panel and Auth routes own browser credential flows. The focused native-frame test also revealed that baseline audit inspected the old `config/webauthn.json` filename. Passkey reads and writes use `PluginStateStore` and its canonical document. A leftover JSON file could trigger a false warning while a canonical document with lax permissions went unchecked.

Agent sign-in can return a browser approval URL and accept a terminal approval code. It belongs with `key` and `secret` in the sensitive-output classification.

References reviewed on November 8. [WebAuthn Level 3](https://www.w3.org/TR/webauthn-3/), [Google OAuth web server flow](https://developers.google.com/identity/protocols/oauth2/web-server), [SSSS specification](https://github.com/gregiteen/ssss/blob/main/docs/ssss-spec.md), [DESIGN.md specification](https://github.com/google-labs-code/design.md).

AU-B07. The installed Home only reads local sign-in readiness. It omits the encrypted store inventory, registered brains, and Mesh machines. The legacy management panel makes same-origin requests inside a sandbox whose CSP blocks connections, and attempts the deliberately blocked sensitive key operation. The dashboard already has authenticated owner reads for credential metadata, brain registry, and Mesh inventory. [WebAuthn browser requirements](https://developer.mozilla.org/en-US/docs/Web/API/Web_Authentication_API) · [Accessible status messages](https://www.w3.org/WAI/WCAG21/Understanding/status-messages)

AU-B08. The inventory initially provides read-only rows. Auth already owns scoped API routes for updating stored metadata, replacing a value, and deleting a stored credential. Repository bindings are stored metadata and can outlive a provider integration. The operator identified two Twilio records for review.

AU-B08 binding evidence. The brain API returns one `dabber-crm` registration. Auth metadata has 15 bindings spelled `dabber-crm` and seven spelled `dabber_crm`. The Auth audit shows October 22 imports and October 25 binding edits for the Twilio API key secret and auth token. The SID arrived through a store merge and has another binding. The primary SMS transport moved earlier. A legacy notification Edge Function still reads the auth token. No direct runtime references were found for the API key secret or SID in the inspected checkout. Production Edge deployment remains unverified.


## G2 Collab compatibility — 2026-11-15

G2 audit complete: session-credentials only verifies encrypted collaboration_password_hashes; legacy standalone stores passwordHash on users. No compatible Auth API exists. Need explicit verification method with supplied legacy hash, without imports, fallback secrets or writes. Existing encrypted credential must win. Official bcrypt compare docs checked: https://github.com/kelektiv/node.bcrypt.js .

## DOCS-QS-01 — Local quick-start evidence (2026-11-21)

The owner README is the explanation entry point. Its generated or previously modified pages are outside this documentation pass. The installed `total-recall auth --help` command succeeded. Focused baseline using `total-recall auth --help`. Installed command help only; exit 0.

Only command discovery was exercised. Account or provider readiness needs separately authorized Auth access.

Disposition: preserve the observed boundary and publish it alongside the runnable quick start. See [Quick start and screenshot](../../../QUICKSTART.md#local-verification) and [captured output](../../../evidence/quickstart-cli.png).

## KEY-HEALTH-01 — Stored keys are not tested or cleaned on a schedule (2026-11-30)

- `plugin.json` declares no `tasks`: `secret account-sync`, `rotation-due` and `rotate-auto` run only when someone types them, so dead keys (two Telnyx keys on 2026-11-28) sat in the stores for weeks. Greg, 2026-11-28: "fix the secrets plugin so keys stay updated"; rule invariants-365b7f4b.
- Every probe in `src/provider-account-sync.mjs` sets `key_valid: false` on any non-2xx response, so a provider outage or rate limit (429, 5xx) reads the same as a revoked key; nothing can act on it safely.
- Nothing removes a rejected key. `secret delete` is local only, and the grant sync (`secrets-sync.mjs`) restores a leader-granted key on a follower on its next run; the leader's removal is what propagates (followers drop keys the leader stops granting, `mesh_synced`).
- No alert reports a dead key.

## VB-W1 — Device credentials (A-001, A-010)

- The host mounts Auth's owner router. Auth validates scoped Bearer keys, but has no one-time pairing, device inventory, or device revocation routes. Its key store already writes hashes and metadata through native SSSS.
- The pinned SSSS 0.14.8 core registry leaves device records to an extension. The coordinator's corrected C1 contract assigns the validated `device:record` registry to Auth. The registry requires `revoked_at` for revoked records and a kebab-case ID. The existing host adapter can commit these documents through the SSSS kernel in-process. W8 owns dashboard Bearer client changes.
- Confirmed the kernel contract against the installed SSSS source. Checked the public [Node crypto reference](https://nodejs.org/api/crypto.html) and [Express rate limiter configuration](https://express-rate-limit.mintlify.app/reference/configuration).
- W5 needs an Auth-verified device ID for C7. The generic Bearer principal currently omits the ID of the verified device.

## Research removal for Total Recall 3.52.21

The shipped Auth manifest declares `secret-integration-research`. Its queue and gate shims load paths that Core 3.52.21 removes. The operator's Research removal applies to this dormant feature in the package as well as to Core's public interfaces.


## Mesh Home profile layout

Dashboard verification discards signed local account and Google subject claims. The device pairing code currently carries no verified owner identity. Existing paired records cannot prove which account created them.

## Link Agent Wallet integration — 2026-12-12

Link Agent Wallet uses separate user OAuth authorization at Link; existing Stripe merchant secret keys cannot authenticate it. Official native CLI v1.7.1 is installed on Mac mini and payment-only enrollment has been initiated, but authentication is not yet verified. No credentials or verification codes belong in project documentation. Official references: [Link CLI setup](https://link.com/skill.md), [Link Agent Wallet](https://docs.stripe.com/agentic-commerce/agents/link-agent-wallet), [spend requests](https://docs.stripe.com/agentic-commerce/agents/link-agent-wallet/use-link-wallet-pay-online.md), [OpenRouter support](https://openrouter.ai/support/), [credits API](https://openrouter.ai/docs/api/api-reference/credits/get-credits).

## December 12 — Payments owner implementation and verified Link approval boundary

Architecture decision approved by operator: the new dedicated Payments plugin (tr-plugin-payments / PAYMENTS_PLUGIN) owns provider-independent purchase requests, policy, approval orchestration and operational settlement state. Stripe remains provider-specific Link execution owner, Auth retains grants, Accounting retains evidence/books, AI Models requests replenishment, Automations schedules only explicitly approved policy. This supersedes earlier Stripe-owned orchestration language. Link native authorization is verified on Mac mini. Payments request/quote and provider approval foundation implemented; no merchant checkout execution, live charge, accounting posting or automatic recharge completed.

## December 12 — Auth-owned Link lifecycle and operator-reviewed Accounting evidence

Auth now owns link-status, link-connect and link-disconnect. The native CLI preserves a connected or pending session, requests payment-only enrollment, projects only safe status and validates pairing URL before returning it. Disconnect verifies local session clearing only; remote revocation requires Link Connections. Stripe delegates grant status to Auth. No native token export, duplicate store, or production logout. Focused 4/4 Link tests passed.

## FC-02 — external post-quantum event signer prototype (2026-12-15)

Generic audited getSecret invokes native plugin metadata storage, causing recursion if those writes require the same signer. Prototype src/ssss-event-signer.mjs avoids that loop with two distinct pinned Auth-held ML-DSA-87 keys and a dedicated owner-only SSSS audit chain; signBytes returns only after signed audit append. Candidate tests exercised actual encrypted disposable secrets, signature verification, authorization/workspace denial, missing audit key and corrupted audit history. Installed package refuses unsupported capability. Limitations: trusted same-process caller, no IPC isolation, no external checkpoint or cross-process audit transaction, no key rotation or worker integration; initial public-key derivation reads Auth internally, not an external key export. Audit records prove signature issuance, not target commit. Existing generic Auth metadata paths remain unchanged.

### FC-02 — signer audit witness contract

A valid signed prefix alone is insufficient against rollback. createSsssEventSigner now requires a trusted witness with read and advance CAS methods and the SSSS host transaction lock capability. Disposable candidate tests: two instances, valid-prefix truncation, failed witness update, unacknowledged suffix and corrupt audit fail closed. Witness fixture is memory-only. Installed package capability refusal verified; independent durable authority and cross-process failure testing remain open.

Three targeted signer tests passed; actual cross-owner Auth to EDDIE to AI Models ML-DSA-87 signature verification passed. Full Auth suite not run. No real credential access, provision, grant or deployment.

Full npm test exit 0: 51 Node tests and 403 Vitest tests across 45 files, no failures. Native EDDIE owner integration passed twice. No production credential or grant changes in this acceptance pass.

Found generic projection included unbound or explicitly selected private key references. Added dedicated exclusion and tested direct selector cases plus existing export/custody suite (37/37). No production key was created or exposed.


Phone authorization: Auth now owns a dedicated in-process ML-DSA-87 signer with exact workspace/principal/agent approval fields, key pinning and explicit owner authorization. Fixture tests exercise denied signing and exclusion from generic environment projection. No production key or grant provisioned.


## AU-B08 concurrent credential creation — 2026-12-17 UTC
Source inspection: create-only duplicate check occurs before async encryption and whole-store write, so concurrent requests can both accept a name or discard unrelated writes. Sync session/OAuth writes and async metadata/sync writes share the gateway. Acceptance must prove duplicate refusal and no stale snapshot overwrite on synthetic data. Explicit rekey is a separate multi-carrier transaction; do not claim its concurrency qualified without a dedicated test.


AU-B08 result: committed bcd4aa8. Baseline synthetic concurrent create-only regression failed (both accepted). Corrected gateway serializes ciphertext compare-and-commit using SSSS native file lock in a private worker; sync and async saves share the boundary. Four focused suites 32 pass; mesh sync mock suite 2 pass; grant suite 11 pass after fixing unversioned test reset; login sync and signer 40 pass; merge and single-store node tests 14 pass. Total 99 distinct focused tests pass. Concurrent HTTP 201/409 and stale sync/async refusal verified. No live secret changed. Rekey and old/noncooperating writers not qualified by this evidence.


Rekey review: the previous transaction reads and stages ciphertext asynchronously before replacing the store without participating in the ordinary commit lock. A concurrent rekey or credential commit could overwrite the newer state. Test competing rekeys and stale normal writes with isolated synthetic stores.


Rekey verification: c0ac874. Reproduced competing rekeys both reporting success before correction. Final five suites 44/44 exit 0, 28.65s. Verified one winning rekey, overlapping ordinary write conflict, wrong-carrier snapshot refusal, old-key restore denial, fresh post-rekey write, existing Keychain rollback, session and OAuth compatibility. Synthetic stores and mocked Keychain only. Crash recovery during multi-carrier rotation and legacy noncooperating processes are not qualified.


2026-12-17 full owner qualification: receipt 706db504-9102-4b07-b3fd-3e06e5575147 at c0ac8740, exit 0, both configured gates ran with zero findings; Node tests 54/54, Vitest 408/408 across 45 files. Report clean and fresh for tracked files, but cleanSource:false due concurrent uncommitted owner work. npm pack dry-run exit 0, 99 entries including both commit lock and worker plus rekey/gateway; no secret store, env or test paths in inventory scan. Core Auth scoped synchronization passed zero drift; no actual rekey or deployment.


### Delegated household voice — 2026-12-17
Cloud Auth reports Google OAuth not configured and zero connected accounts; Family Hub uses its own verified magic-link sessions. A Google-only identity mapping cannot establish a real household voice grant. Separate delegated grants must never become dashboard or PAT authority.


### Checkpoint witness signing custody — 2026-12-17
The generic Auth store supports environment and Mesh projections; storing a witness private key there would put independent custody at risk. The new dedicated Auth signing compartment is not visible to generic list/get or projection, even an explicitly granted Mesh key. Targeted signer and released SSSS integration tests passed (2/2); Mesh, environment-export and rekey regression suites passed (47/47). No permanent production key or independent administrator enrolled.

## Service credential custody — 2026-12-17

Service integration identified a custody gap: the existing issue command returns a one-time credential, while the encrypted store is a separate operation. Auth needs a native, independently authorized operation with no plaintext output, exact reviewed scope, create-only storage and fail-closed recovery.

## Mesh Auto-Authentication & Passwordless Recovery Audit · 2026-12-24

- **AU-MESH-01 (Mesh Browser Lockout):** `src/server-auth.mjs` already trusts direct unproxied WireGuard/Headscale mesh sockets (`isMeshIp(req.socket?.remoteAddress) && forwardedClientIps(req).length === 0`) inside `requireHttps` and `requireAuthOrLocal`, yet `requireAuth` rejects browser requests without a `session` cookie with HTTP 401. Enrolled mesh machines opening the dashboard in a browser are forced onto a password prompt with no recovery path.
- **AU-PWDLESS-01 (Missing Passwordless Email/Phone Codes, Magic Links & Password Reset):** `src/routes/auth.mjs` offers only bcrypt password login, WebAuthn passkeys (blocked by browsers on non-HTTPS mesh origins), and Google OAuth, with zero "Forgot password" recovery, zero 6-digit email/SMS verification codes, and zero magic-link sign-in.
