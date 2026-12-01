# AUTH_SIGN_IN_RUNBOOK — Audit

> **Project Prefix**: `AUTH_SIGN_IN_RUNBOOK`
> **Kanban State**: 🏗️ In Progress
> **Author**: Codex
> **Date**: 2026-11-21
> **Audit Status**: Complete
> **Audited commit**: 327d923

---

## Process note

The local source inventory and selected offline baseline preceded these documents. The existing Auth Card project and host settings are outside this change.

## 1. Scope and method

Trace Auth sign-in, vault access, mesh identity and transfer, backup and restoration across the Auth `327d923`, Mesh `f8e47d5`, Security `287e0e1` and core `d1f157d4` source checkouts. Scope excludes live stores, service/user sessions, policies, hosts, device collection, and provider connections.

## 2. Inventory

Auth owns dashboard routes, passkey state, OAuth, and vault custody. Mesh owns Headscale and Tailscale identities, enrollment, and file push. Core owns brain archive restore. The [runbook](../../../AUTH_SIGN_IN_RUNBOOK.md) references those exact owner files.

## 3. Runtime surface

Auth manifest and CLI declare dashboard, provider, passkey, bearer, inventory and rotation operations. Mesh CLI declares enrollment, grants, policy and transfer. The rehearsal uses owner test files with an empty inherited environment.

## 4. Data and state

Auth values are ciphertext at rest. Login is a separate signed dashboard session. Mesh-granted values become application JSON at the sender and recipient. Synthetic test stores are temporary.

## 5. Integrations

Google OAuth has provider origin, browser-bound state and PKCE. Agent-login profiles contain `agy` only. Headscale REST controls mesh registration/policy, Tailscale carries peer traffic, and OpenSSH is used by file push and deployment projection.

## 6. Security and privacy

Use only user-confirmed origins. Avoid live URLs, credentials and participant metadata in review evidence. Forwarded-header behavior and WebAuthn user verification are separate deployment checks.

## 7. Standing-rule conflicts

The general edit/test acknowledgement can invoke dependency restoration. This lane uses existing dependencies and source inspection, with no install, vault retrieval, or remote harness.

## 8. Quality baseline

Connected Mac, Node 25.9.0, three Auth owner files: origin binding 17/17, mocked Google OAuth 9/9, fixture rekey 5/5. The inherited environment was cleared and host carriers disabled. Installed Codex help confirmed `codex login status`. See [evidence](evidence/README.md).

## 9. Debt and limits

Passkey support and dashboard step-up do not establish mandatory MFA. Mesh starts with a permissive example policy and unattended pre-auth may bypass a human IdP prompt. No live host enforcement, operator recovery process, or destination encryption was inspected.

## 10. Deploy and operations

Local docs and an offline reproducer only. Production identity, ACL, rekey and backup/restore require separate explicit operator approval.

## 11. Content and product fit

Operators need static origin references, a clear place to perform sign-in, and distinct recovery paths when authentication and vault unlock differ.

## 12. Findings register

| ID | Severity | Finding | Disposition |
| --- | --- | --- | --- |
| A-001 | P1 | Dashboard, consent and device enrollment destinations have different trust boundaries | Label static origins and runtime URLs |
| A-002 | P1 | Vault unlock and host origin binding are separate from sign-in | Document exact boundaries and fixture proof |
| A-003 | P1 | At-rest and hop encryption leave values accessible to authorized endpoints | Document transport and custody without a blanket claim |
| A-004 | P2 | Production MFA and rollback remain operator decisions | Record approval and verification gates |

## 13. Impact

Use A-001 and A-002 in the sign-in/runbook; use A-003 and A-004 in mesh, recovery and approvals. Changes are documentary and do not alter host runtime.

## 14. Decisions

Wait for explicit approval naming the target, exact change, test data, impact window and rollback before any live work.

## Completion checklist

- [x] Owner instructions, source identity and focused synthetic baseline recorded.
- [x] Findings, boundaries and evidence linked.
