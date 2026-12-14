# AUTH_PASSWORD_MIGRATION — Architecture

> **Project Prefix**: `AUTH_PASSWORD_MIGRATION`
> **Kanban State**: 🏗️ In Progress
> **Author**: Codex
> **Date**: 2026-11-21
> **Based on audit**: AUTH_PASSWORD_MIGRATION_AUDIT.md (Complete, 327d923)

---

## Auth owner boundary

M-001. A shared pure URL normalizer accepts only explicit HTTP(S) endpoints without userinfo, wildcards, raw whitespace/control characters, backslashes or encoded authority. It returns the canonical origin. The Auth configuration and metadata writers reuse it. Invalid explicit lookups stop before consulting either credential store or legacy files. Existing consumers resolving a valid origin retain the existing Auth-first order.

## Browser boundary

M-002/M-003. Keep the vault and action handoff separate. A potential Chrome extension uses only publicly supported interfaces. It never reads saved passwords or uses private APIs, plaintext CSV, cookies, broad host permissions or wildcard origins. A separately approved native operation must bind the specific HTTPS origin, tab, action and reviewed account selection. Its one-time authorization must expire quickly, be consumed atomically, and refuse replay, redirects and origin changes. Do not implement that flow before the supported interface and safe credential handling are verified. Telemetry contains outcome only.

## Recovery

M-004. First verify the site's existing recovery method using the native manager and an isolated synthetic rehearsal. Proceed to a single approved low-impact pilot only after the full browser-to-host boundary and rollback can be tested without exposing a value.

## Screenshot evidence

The [terminal evidence](evidence/README.md) covers origin admission and existing connection, mocked OAuth and rekey behavior. Browser handoff remains a separate phase.
