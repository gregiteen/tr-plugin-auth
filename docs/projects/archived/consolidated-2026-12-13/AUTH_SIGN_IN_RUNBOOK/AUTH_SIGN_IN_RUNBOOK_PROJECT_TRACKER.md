# AUTH_SIGN_IN_RUNBOOK — Project tracker

> **Project Prefix**: `AUTH_SIGN_IN_RUNBOOK`
> **Kanban State**: 🏗️ In Progress
> **Author**: Codex
> **Date**: 2026-11-21
> **Based on audit**: AUTH_SIGN_IN_RUNBOOK_AUDIT.md (Complete, 327d923)

---

## ✅ Phase 0: Audit

- [x] Record owner sources and run a synthetic baseline.

## ✅ Phase 1: Runbook and rehearsal

- [x] Write the [operator runbook](../../../AUTH_SIGN_IN_RUNBOOK.md).
- [x] Add a local fixture rehearsal and [evidence index](evidence/README.md).

## ⏳ Final phase: Verification

- [x] Validate documentation links and inspect the fixture capture.
- [ ] Live identity, ACL, credential and service changes require a separately approved target and plan.

## Action Log

| Timestamp (UTC) | Agent | Action / files or commands | Result | Evidence |
| --- | --- | --- | --- | --- |
| 2026-11-21T08:06:10Z | Codex | Read owner instructions and relevant source. Ran three isolated Auth fixture files, then created ordered project docs and the runbook. | 31/31 offline; no live store or provider used. | [Evidence](evidence/README.md) |
| 2026-11-21T08:08:08Z | Codex | Inspected the captured Mac terminal output and checked the runbook and project documentation links. | Verified locally. | [Terminal capture](evidence/auth-fixtures.png) |
