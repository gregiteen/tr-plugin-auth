# AUTH_CARD — Development Plan

> **Project Prefix**: `AUTH_CARD`
> **Kanban State**: 🏗️ In Progress
> **Author**: Antigravity
> **Date**: 2026-10-25
> **Audit Reference**: `docs/projects/in-progress/AUTH_CARD/AUTH_CARD_AUDIT.md`
> **PRD Reference**: `docs/projects/in-progress/AUTH_CARD/AUTH_CARD_PRD.md`
> **Architecture Reference**: `docs/projects/in-progress/AUTH_CARD/AUTH_CARD_ARCHITECTURE.md`

---

## 1. Overview
This plan defines the steps required to finalize documentation for `<tr-auth-card>`, maintain 100% validator pass marks, and establish project tracking.

## 2. Work Breakdown

### Phase 1: Documentation & Standards Alignment
- **Task 1.1**: Initialize the 5-file project set in `docs/projects/in-progress/AUTH_CARD/`.
- **Task 1.2**: Align `ui/DESIGN.md` with active `--face-*` properties and screen hierarchies.
- **Task 1.3**: Validate unit test coverage in `test/card-logic.test.mjs`.

### Phase 2: Quality & Gate Verification
- **Task 2.1**: Run `node --test test/card-logic.test.mjs` to confirm screen and verdict logic.
- **Task 2.2**: Run `record.mjs` to ensure zero errors and zero card warnings.
- **Task 2.3**: Verify strict adherence to the preposition prohibition rule across documents.

## 3. Risk Mitigation
- **Secret leakage**: Ensure no testing artifact references plain secrets.
- **Component isolation**: Verify that Shadow DOM encapsulation prevents style bleed.

## Least-privilege secret grants (2026-10-29)

Finding: the leader (cloud) holds 130 secrets: 97 bound to a repo, 33 unbound, 39 that share a value with another key, 65 reporting an error status. A `*` grant sends all of them to a node, so one compromised node means rotating all of them.

Planned, in order:
1. Revocation deletes only keys the sync created (`mesh_synced`), never keys the node already held. Done in `src/secrets-sync.mjs`, spec added.
2. Parallel key fetch (8 at a time) so a laptop sync takes under a minute. Done.
3. Grant by repo: `mesh grants add --node <n> --repo <name>` resolves to the keys whose `repos` metadata names that repo, evaluated on the leader. Not started; needs a per-node list of which repos run there.
4. `auth secret prune --dry-run`: list unbound, errored or duplicate keys for deletion or consolidation. Not started.
5. Default grants are named keys, never `*`; the CLI warns on `*`. Not started.
