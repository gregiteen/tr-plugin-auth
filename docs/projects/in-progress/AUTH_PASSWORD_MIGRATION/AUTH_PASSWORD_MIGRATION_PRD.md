# AUTH_PASSWORD_MIGRATION — Product requirements

> **Project Prefix**: `AUTH_PASSWORD_MIGRATION`
> **Kanban State**: 🏗️ In Progress
> **Author**: Codex
> **Date**: 2026-11-21
> **Based on audit**: AUTH_PASSWORD_MIGRATION_AUDIT.md (Complete, 327d923)

---

## Requirements

- M-001. Reject credential-bearing or ambiguous Auth endpoint forms before writes or credential lookup. Keep normal HTTP(S) origin matching by scheme, hostname and effective port.
- M-001. Keep valid existing bindings, including explicit localhost and IPv6 origins, and preserve existing origin separation and fail-closed Auth behavior.
- M-002. Keep saved passwords in Chrome or Apple Passwords while the destination is unverified. This change must not expose a new path into the Auth store.
- M-003/M-004. Identify a staged one-account recovery and action pilot only after the necessary boundaries are demonstrated.

## Acceptance

A synthetic suite proves refusal without credential values in diagnostics, no write on rejection, working canonical origins, and no cross-origin or legacy fallback for invalid explicit input. Existing connection, rekey and mocked OAuth suites remain green.

## Screenshot evidence

The [terminal evidence](evidence/README.md) covers the Auth endpoint acceptance gate. The browser action and recovery pilot gates remain open.
