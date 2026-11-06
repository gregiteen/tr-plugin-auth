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
