---
name: repo-expert
description: >-
  Use this skill when you need to understand codebase architecture, file
  structure, and runtime topology. MANDATORY: You MUST read the full SKILL.md
  file before executing.
repo_scoped: true
repository_id: "tr-plugin-auth"
generated_at: 2026-10-26T01:58:19.147Z
generated_from: tr-plugin-auth
---

# tr-plugin-auth — Codebase Architecture

> White-label Total Recall auth plugin: Passkey biometric FIDO2 and Google OAuth2 authentication.

> **Auto-generated** by `npx total-recall skill generate-expert`. Regenerate anytime to stay current.

## Stack

- **Languages**: JavaScript (98 files), Markdown (11 files), Python (1 files)
- **Frameworks**: Express
- **Tests**: Vitest
- **Module system**: module
- **Package manager**: npm

## Directory Structure

```
docs/
  projects/
    in-progress/  (1 items)
scripts/  (1 items)
src/
  routes/  (5 items)
test/  (37 items)
ui/  (3 items)
```

## Entry Points

- **main**: `cli.mjs` (main)

## Agent Skills

- **project-management**: Manage five-file project docs, trackers, GitHub issues and reviews.
- **repo-expert**: Read for repository architecture and ownership; load only relevant reference sections.
- **total-recall**: Operate Total Recall memory, instructions, plugin discovery and runtime; route auth/secrets, OpenWiki, CRM and mesh work to their owning plugins.

## Config Files

- **package.json scripts**: test
- vitest.config.mjs
- .env.example
- AGENTS.md
- CLAUDE.md
- INSTRUCTIONS.md
