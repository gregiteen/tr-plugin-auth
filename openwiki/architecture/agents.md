---
type: architecture
title: Agents Architecture
description: The design and architecture of the agents system that powers interactive capabilities.
tags: [architecture, agents]
verified:
  - by: openwiki/0.7.3
    at: 2026-11-12T21:41:09.185Z
sources:
  - id: openwiki-source-32360615bac8863caa0a35b7
    resource: repo://src/agent-dir.mjs
  - id: openwiki-source-0990335ba4d04b0f27dc847b
    resource: repo://src/agent-login.mjs
  - id: openwiki-source-3ce6cb399dbe6bef7e264466
    resource: repo://src/runtime.mjs
---

## Agents Architecture

> Scope note: this page describes the skills library the wiki generator exposes to agents. What this repository's code does for agents is agent CLI sign-in: [src/agent-login.mjs](../../src/agent-login.mjs) (`total-recall auth agent list|login <agent>`, one profile, `agy`) and, since plugin 1.3.11, `total-recall auth agent codex-login …`, which shares the Codex ChatGPT login across the mesh. See [Auth Plugin Architecture](auth-plugin.md) and [Codex ChatGPT Login Sync](../workflows/codex-login.md).

The agents system provides interactive capabilities by combining specialized components and domain knowledge. Key architectural elements include:

### Core Components

- **Skills Library**: Provides specialized capabilities through a progressive disclosure pattern
- **Skills Management**: Enables discovery, selection and execution of skills based on task requirements

### Responsibilities

- Identify applicable skills based on user tasks
- Execute skill workflows to complete complex tasks  
- Manage skill lifecycle and dependencies

### Skills System

You have access to a skills library that provides specialized capabilities and domain knowledge.

**Skills Skills**: `/skills/` (higher priority)

**Available Skills:**

- **mermaid-diagrams**: Embed Mermaid diagrams in generated wiki pages. Use whenever documenting a runtime or request flow, a call sequence, a state machine or lifecycle, a data model or entity relationships, or non-trivial control flow, since these are clearer as a diagram than as prose. Also use when an update run touches a page that already contains a mermaid fence, or a page that contains a text fence a previous run degraded.
  → Read `/skills/mermaid-diagrams/SKILL.md` for full instructions
- **write-connector**: Add a new built-in OpenWiki source connector. Use when a user asks to create or implement an OpenWiki connector.  
  → Read `/skills/write-connector/SKILL.md` for full instructions

**How to Use Skills (Progressive Disclosure):**

Skills follow a **progressive disclosure** pattern - you know they exist (name + description above), but you only read the full instructions when needed:

1. **Recognize when a skill applies**: Check if the user's task matches any skill's description
2. **Read the skill's full instructions**: Use `read_file` on the path shown in the skill list above.
   Pass `limit=1000` since the default of 100 lines is too small for most skill files.
3. **Follow the skill's instructions**: SKILL.md contains step-by-step workflows, best practices, and examples
4. **Access supporting files**: Skills may include scripts, configs or reference docs - use absolute paths

**When to Use Skills:**
- When the user's request matches a skill's domain (e.g., "research X" → web-research skill)
- When you need specialized knowledge or structured workflows  
- When a skill provides proven patterns for complex tasks

**Skills are Self-Documenting:**
- Each SKILL.md tells you exactly what the skill does and how to use it
- The skill list above shows the full path for each skill's SKILL.md file

**Executing Skill Scripts:**
Skills may contain scripts or other executable files. Always use absolute paths from the skill list.

**Example Workflow:**

User: "Can you research the latest developments in quantum computing?"

1. Check available skills above → See "web-research" skill with its full path  
2. Read the full skill file: `read_file(file_path, limit=1000)`
3. Follow the skill's research workflow (search → organize → synthesize)
4. Use any helper scripts with absolute paths

Remember: Skills are tools to make you more capable and consistent. When in doubt, check if a skill exists for the task!
---
