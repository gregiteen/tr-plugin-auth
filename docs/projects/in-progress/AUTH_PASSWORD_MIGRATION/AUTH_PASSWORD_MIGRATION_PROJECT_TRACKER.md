# AUTH_PASSWORD_MIGRATION — Project tracker

> **Project Prefix**: `AUTH_PASSWORD_MIGRATION`
> **Kanban State**: 🏗️ In Progress
> **Author**: Codex
> **Date**: 2026-11-21
> **Based on audit**: AUTH_PASSWORD_MIGRATION_AUDIT.md (Complete, 327d923)

---

## ✅ Phase 0: Audit

- [x] Record scope, prior owner state and isolated passing baseline.

## ⏳ Phase 1: Fix audit findings

- [x] M-001. Harden Auth endpoint origin admission and verify legitimate behavior.
- [ ] M-002/M-003. Establish browser-held custody and a supported scoped action contract.
- [ ] M-004. Verify recovery and request authorization for one low-impact pilot once ready.

## ⏳ Final phase: Verification

- [x] Run selected synthetic tests and inspect the terminal capture.
- [x] Record the rollout and recovery blockers for operator review.

## Verification Log

- Auth connection fixtures **21/21**, mocked Google OAuth **9/9**, synthetic rekey and rollback **5/5**.
- Syntax checks on the three source modules and the changed spec passed. The scoped Git whitespace check passed.
- The browser action admission contract, user presence, exact tab and origin binding, and real-site recovery are open. Browser passwords remain in the native manager.

## Screenshot evidence

The inspected [terminal capture and replay command](evidence/README.md) record the offline fixture result.

## Action Log

| Timestamp (UTC) | Agent | Action / files or commands | Result | Evidence |
| --- | --- | --- | --- | --- |
| 2026-11-21T08:10:57Z | Codex | Inspected owner and installed paths, Auth source, skills and connection fixtures. Ran the existing offline rehearsal before editing source. | Baseline 31/31. Isolated review can proceed. | [Audit](AUTH_PASSWORD_MIGRATION_AUDIT.md) |
| 2026-11-21T08:15:35Z | Codex | Added explicit origin validation to connection and credential metadata paths. Ran the scoped offline rehearsal and inspected its terminal evidence. | 35/35 passed. Browser action and recovery gates remain open. | [Evidence](evidence/README.md) |
