# AUTH_PASSWORD_MIGRATION — Audit

> **Project Prefix**: `AUTH_PASSWORD_MIGRATION`
> **Kanban State**: 🏗️ In Progress
> **Author**: Codex
> **Date**: 2026-11-21
> **Audit Status**: Complete
> **Audited commit**: 327d923

---

## Process note

The audit, source inspection and baseline preceded source changes. This readiness project is separate from the operator sign-in runbook.

## 1. Scope and method

Review explicit Auth connection-token and origin metadata entry points, plus high-level browser-password boundaries. The work uses the Auth owner source on the connected Mac and synthetic disposable fixtures. Real stores, accounts, browser entries, clipboard, Keychain, imported CSV and external transmissions are excluded.

## 2. Inventory

| Area | Owner source | Role |
| --- | --- | --- |
| Backend binding | `src/configuration.mjs` | Resolve, store and guard the token's origin. |
| Secret metadata | `src/secrets-store.mjs` | Validate and normalize writes to existing encrypted state. |
| Delivery boundaries | `src/routes/secrets.mjs`, `src/mesh-secrets.mjs`, `src/secrets-env-export.mjs` | Administrative reveal, explicitly granted peer reads and environment projection. |
| Recovery | `src/secrets-rekey.mjs` | Synthetic rehearsal already exists for rekey and rollback. |

The project tracks only authored source, tests and synthetic evidence. Actual vaults and browser data are outside it.

## 3. Runtime surface

The host calls `saveConnectionToken`, `connectionToken` and `assertLegacyTokenNotRebound`. `mergeSecretMeta` is also called by the generic secret administrator. There is no new CLI, HTTP route, schedule, service or env setting.

## 4. Data and state

The existing Auth owner stores encrypted values and a canonical `bound_origin`. A successful match can return a value to its existing trusted runtime consumer. Some explicitly authorized administrative and peer paths carry values. Origin matching and browser custody are separate controls.

## 5. Integrations

No browser vault connector or service account is part of this patch. Existing browser password entries remain under Chrome or Apple control. Chrome Checkup, Google and Apple findings are remediation inputs only.

## 6. Security and privacy

The two existing URL normalization paths relied directly on the forgiving WHATWG parser. It can discard userinfo and repair ambiguous input. Confirmed by source inspection. The Auth host can validate the full endpoint form before interpreting its origin and reject an invalid explicit lookup before opening its store. This is local input handling. The synthetic tests exercise refusal and acceptance only.

General-purpose Auth reveal, mesh grants and export contracts are inappropriate for a browser password pilot until policy is enforced across all endpoints and projections. The separate [sign-in runbook](../../../AUTH_SIGN_IN_RUNBOOK.md) covers existing Auth custody and transport.

## 7. Standing-rule constraints

Full edit/test preflight can restore dependencies or use external resources. This review uses the existing local dependencies and selected approved synthetic gates. No private Total Recall or Dot content was consulted.

## 8. Quality baseline

Connected Mac, Node 25.9.0, working tree at `327d923` with pre-existing unrelated docs and package edits. The touched source/test files were clean. `sh docs/projects/in-progress/AUTH_SIGN_IN_RUNBOOK/evidence/rehearse.sh` passed **31/31** with inherited environment cleared and host credential carriers disabled. Syntax and scoped whitespace checks belong to the post-change gate.

## 9. Debt and uncovered paths

The host still has general credential consumers. The origin validator is not proof of complete native browser integration, trusted proxy configuration, provider login, or every downstream credential call.

## 10. Deploy and operations

Local owner diff only. The installed Auth directory is a separate copy. Runtime rollout, settings changes, credential rotation and vault backfill require separate approval. Revert the scoped review diff to roll back the code.

## 11. Product fit

Close a bounded Auth ambiguity before considering a one-account pilot. A safe browser action must use explicit operator authorization and must keep browser-vault secrets out of the model and bridge payload.

## 12. Findings register

| ID | Severity | Finding | Evidence | Disposition |
| --- | --- | --- | --- | --- |
| M-001 | P1-high | Connection and metadata parsers accept ambiguous forms that the URL parser normalizes | `src/configuration.mjs`, `src/secrets-store.mjs` | Fix with a shared explicit endpoint validator and tests |
| M-002 | P1-high | Auth's general provider store has authorized value-bearing reveal, mesh and export pathways | `src/routes/secrets.mjs`, `src/mesh-secrets.mjs`, `src/secrets-env-export.mjs` | Browser passwords remain in their native manager |
| M-003 | P1-high | No browser-vault enrollment or exact tab/action admission contract was verified | Owner manifest, browser handoff scope | Require a separate phased capability audit and approval |
| M-004 | P2-medium | Recovery and verified Chrome custody are required before real rotation | Rekey fixtures and operator scope | Rehearse synthetic recovery first |

## 13. Impact

M-001 can be fixed independently with synthetic data. M-002 through M-004 prevent any conclusion that the current Auth destination is ready for browser-password enrollment.

## 14. Decisions

Proceed with a review-only origin fix and synthetic test. Treat browser action design as a separate phase. A real pilot requires approval for one low-impact account, its exact official origin/action, an isolated deployment, and a proven recovery route.

## Completion checklist

- [x] Baseline and package/source identity recorded
- [x] Findings have scope, evidence and disposition
- [x] No existing storage, browser records or credentials consulted

## Screenshot evidence

The [terminal evidence](evidence/README.md) records the 35-test post-change check against the 31-test isolated baseline.
