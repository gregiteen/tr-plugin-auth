# AUTH_CARD — Audit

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

## AU-CODEX-01 — Codex ChatGPT login is not owned by mesh Auth (2026-12-04)

Greg, 2026-12-04: "Cloudroom must be identical to the Mac mini, and the mesh owns Auth and all secrets. Every mesh node gets every credential and the Codex ChatGPT login from mesh Auth", including the `cloudroom-agent` account on the cloud node 100.64.0.1. An agent, not Greg, wrote the claim that Cloudroom holds no credentials. That claim is wrong.

Findings in this checkout (Auth 1.3.10, `1cdf022`):

- Auth projects exactly one tool login: `gh` from `github_token` (`src/login-projections.mjs` `projectGithubLogin`, driven by `src/secrets-sync.mjs` `projectLogins` inside `syncLoop`). Nothing reads, stores or writes `CODEX_HOME/auth.json`. Each node's Codex login was made by hand, and a node without one cannot run Codex jobs.
- On the Mac mini, `~/.codex/auth.json` has `auth_mode: chatgpt` and the fields `tokens.{id_token, access_token, refresh_token, account_id, login_owner_id, oauth_provenance.{issuer, client_id}}` and `last_refresh`. The access token's JWT lifetime is 10 days (`iat` 2026-11-26T07:52Z, `exp` 2026-12-06T07:52Z), and `last_refresh` matches `iat`. Only key names and timestamps were read, never values.
- The `gh` model carries over: a store copy reaches each follower through the grant sync, and a follower that writes its own newer copy must send it to the leader, as `adoptGithubLogin` does, because the next sync overwrites a follower's own key (AU-B04).

### Codex refresh behavior (verified against source, not only the docs)

The brief quotes the docs as saying "refresh at about 8 days". The source is more specific. openai/codex `codex-rs/login/src/auth/manager.rs` at `0f5e7be1a72a27341597f4ddf71ed90983e11093` (2026-12-02; the brief's `core/src/auth.rs` path no longer exists):

- Lines 245–246: `TOKEN_REFRESH_INTERVAL: i64 = 8` (days) and `CHATGPT_ACCESS_TOKEN_REFRESH_WINDOW_MINUTES: i64 = 5`.
- Lines 3740–3758 (`proactive_refresh_reason`): when the access token's JWT `exp` parses, the proactive refresh triggers at `exp <= now + 5 minutes`. When `exp` is unreadable, the scheduled refresh triggers when `last_refresh` is strictly older than 8 days. A 401 can trigger a separate recovery refresh. [Pinned Codex source](https://github.com/openai/codex/blob/0f5e7be1a72a27341597f4ddf71ed90983e11093/codex-rs/login/src/auth/manager.rs#L3740-L3758)
- Lines 3559–3605 (`refresh_token_with_reason`): before it refreshes, Codex re-reads storage and skips the refresh when the stored auth changed (`ReloadedChanged`). It refuses to refresh when the account ID differs. So a copy written to disk ahead of the threshold prevents a node refresh.
- Lines 1773–1817 (`persist_tokens`): Codex writes under `lock_for_write`, requires that the on-disk refresh and access tokens still equal the ones it refreshed, sets `last_refresh = now`, and writes with `compare_and_save`.
- Lines 1821–1900: the refresh is a JSON `refresh_token` grant with a 45 s timeout. `refresh_token_reused` → `Exhausted`, `refresh_token_expired` → `Expired`, `refresh_token_invalidated` → `Revoked`. A 401, any classified reason, or a 400 `invalid_grant` is permanent and is cached against that auth snapshot. A refresh from a stale copy therefore signs that node out ("refresh token was already used"). This matches the official guidance in learn.chatgpt.com docs/auth.md and docs/auth/ci-cd-auth.md: share auth.json only with serialized writes and written-back refreshes.

Consequences for the design:

1. The leader must refresh the stored login while the access token still has days to live (trigger: `exp` within 3 days, or `last_refresh` older than 5 days when `exp` is unreadable). Nodes then always hold a token that is far from Codex's 5-minute window and never refresh on their own.
2. "Newer" means a later `last_refresh` for the same `tokens.account_id`. Equal `last_refresh` with different content is a divergence. A different account or an API-key login is never overwritten.
3. A node whose Codex refreshed anyway (for example, a 401 recovery) holds the only live refresh token. It must be sent to the leader before the next sync, or the sync would bring back the used one. The leader must serialize refresh and write-back, and accept the write-back only when it is newer for the same account.
4. Codex must use file storage (`cli_auth_credentials_store = "file"`, the default); a keyring-configured node is reported, not written.

Refresh protocol at the same commit:

- Endpoint (`refresh_token_endpoint`, `manager.rs` 1919–1925): `CODEX_REFRESH_TOKEN_URL_OVERRIDE`, if set. Otherwise `{tokens.oauth_provenance.issuer}/oauth/token`, falling back to `https://auth.openai.com/oauth/token` (254).
- Client ID: `oauth_provenance.client_id`, otherwise `app_EMoamEEZ73f0CkXaXp7hrann` (1910).
- Request body: JSON `{grant_type: "refresh_token", client_id, refresh_token, refresh_reason}` (`oauth/client.rs` 97–135), with a 45 s timeout.
- Response: `RefreshResponse` has `id_token`, `access_token` and `refresh_token`, each optional (1902–1907). A missing field keeps its old value, and `last_refresh` is set to now. `id_token` stays a raw JWT string in the file.
- Storage (`auth/storage.rs`): writes go to a `.auth-*` temp file (0600), then `sync_all`, then `rename`. Commits take the cross-process `auth.json.lock`/`auth.lock`. `compare_and_save` re-reads the file and fails with "Credentials changed before refresh commit" when the content moved. If Auth replaces the file while Codex is refreshing, Codex's commit fails and Auth's copy stays. Codex does not overwrite it. The storage mode is File by default. The other modes are Keyring, Auto and Ephemeral.
- There is no `codex login` subcommand that forces a refresh. The app-server exposes one only as `GetAccountParams.refreshToken`. The leader therefore performs the same refresh grant itself and writes the result back with the same field rules.

### Follow-up review of the 1.3.11 candidate

- The refresh handler sanitizes its error message but returns the raw provider error code separately. The refresh audit records that code. The follower also returns raw remote stderr when the leader sends no JSON response. Both fields are untrusted diagnostic text on paths that handle the complete login bundle.
- The leader check selects a host. A scheduled pass and a manual refresh can still run on that host at the same time. `acceptCodexLogin` compares the stored timestamp before a separate store write, so the comparison does not serialize token use or conditional writes. This is a release blocker. [OpenAI's CI/CD guide](https://learn.chatgpt.com/docs/auth/ci-cd-auth.md) describes letting Codex handle refresh and requires a single consumer or serialized job stream per copy.
- The installed, pinned SSSS 0.14.8 package already implements asynchronous cross-process file locking for its file adapters. Auth can reuse that lock next to the encrypted store for its refresh, accept and Codex metadata writers. A host-local lock cannot coordinate an independent Codex process on another node.
