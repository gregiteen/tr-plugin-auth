<!-- BEGIN INJECTED ACTIVE DIRECTIVES: do not edit by hand; rebuilt by total-recall surface -->
# Total Recall: start here

**CLI-first execution.** Use the Total Recall CLI for operations. Register new scripts and reusable command sequences with `total-recall composable-cli create` before running them. Use `total-recall automations` to schedule and run recurring work.

This repository uses Total Recall. Its rules are not copied into this file: they are compiled for your task when you acknowledge preflight.

1. Read `.agent/skills/total-recall/SKILL.md`.
2. Run `total-recall tr-preflight --ack --task "<task>" --action read,edit,test` and read everything it prints. Those are the rules for this task. Re-run `tr-preflight --ack` whenever the task, action, or repository changes. Until it passes, working tools are denied.
3. Look commands and architecture up when needed with `total-recall --help`, `total-recall <namespace> --help`, `total-recall plugin library`, and `total-recall openwiki hubs --json`.

**Metaharness task routing.** Main Chat stays with the user and owns the plan and its dependencies. For project work, default to hybrid orchestration with `total-recall meta-harness orchestrate "<task>" --execute --json`. Send the task, context, and constraints without harness or model pins. Decision selects the harness and model from available evidence. Watch and manage jobs, and check their evidence. Manage PRs and landing branches through checks, review, fixes, and authorized landing. Verify and report closure. A Metaharness worker executes its assignment directly to avoid recursive dispatch.

**Lesson Review & flagging.** Whenever you find a problem, run `total-recall flag "<problem and evidence>" [--fix "<suggested fix>"]` from the owning registered repository checkout. The CLI records that checkout path so the follow-up can run after a temporary worktree is removed. The Lesson Review follow-up queue sends the problem to Metaharness for investigation and repair.
<!-- END INJECTED ACTIVE DIRECTIVES -->

# 🔴 MANDATORY FIRST STEP ON EVERY TURN: TOTAL RECALL FIRST
1. Run `total-recall --help` (or `node bin/total-recall.mjs --help`) to discover all tools, plugins, and commands.
2. Read and follow .agent/skills/total-recall/SKILL.md before doing ANYTHING.
3. Run `total-recall context "<task>"` and `total-recall recall "<topic>" --local` before any decision or action.
Total Recall is the mandatory working memory and toolset across all tasks and harnesses. Never skip this.

<!-- OPENWIKI:START -->

## OpenWiki

This repository has a generated `openwiki/` evidence index. It is optional just-in-time context, not required startup reading.

- Do not enumerate, preload, or search wikis at task start. Use retrieval when the user asks for it, when unfamiliar architecture or dependency behavior materially affects the task, or when source inspection leaves an important uncertainty. Stop once the question is grounded.
- When those conditions apply and OpenWiki retrieval tools are available, use `openwiki_search` for just-in-time context and `openwiki_read` for the relevant complete sections. If search returns `workspace_required`, ask which listed workspace to use and retry with its ID.
- Use `openwiki_list_workspaces` or `openwiki_list_wikis` when workspace membership itself needs to be discovered.
- If the retrieval tools are unavailable, read `openwiki/quickstart.md` and follow its links to the relevant pages.
- Treat source code and tests as authoritative. A brief's unknowns and review items are verification gaps, not automatic requirements.
- Prefer the narrowest quiet validation that proves the changed behavior. Preserve complete failure output.

Use the repository's documented maintenance process to refresh generated pages after source changes. Check its configuration and completed runs before relying on automatic updates. Do not hand-edit generated OpenWiki pages unless explicitly asked; prefer updating source code/docs and letting OpenWiki regenerate.

<!-- OPENWIKI:END -->
