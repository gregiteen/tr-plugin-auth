# AUTH_SIGN_IN_RUNBOOK — Architecture

> **Project Prefix**: `AUTH_SIGN_IN_RUNBOOK`
> **Kanban State**: 🏗️ In Progress
> **Author**: Codex
> **Date**: 2026-11-21
> **Based on audit**: AUTH_SIGN_IN_RUNBOOK_AUDIT.md (Complete, 327d923)

---

The runbook follows the source owner boundaries. Auth performs dashboard login, exact-origin token selection, and local rekey. Mesh supplies network membership and SSH. Transfer endpoints can handle plaintext. The offline reproduction clears the inherited environment, disables host credential carriers and uses temporary test state. See the [verified fixture record](evidence/README.md).

No runtime registration, connection or policy change is introduced.
