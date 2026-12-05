---
title: Quickstart
description: Entry point to the Auth & Secrets plugin documentation, with the main commands and links to every page.
type: guide
tags: [getting-started, auth, documentation]
---

# Quickstart

Auth & Secrets (`id: auth`, [plugin.json](../plugin.json)) is the Total Recall plugin that owns the encrypted credential store, dashboard sign-in, access keys, paired devices and mesh secret sync. Run `total-recall auth --help` for the subcommands ([cli.mjs](../cli.mjs)). The sign-in runbook is [docs/AUTH_SIGN_IN_RUNBOOK.md](../docs/AUTH_SIGN_IN_RUNBOOK.md).

## Common commands

- `total-recall auth status [--json]` - passkeys and Google configuration.
- `total-recall auth secret --help` - store operations (set, get, rotate, account-sync, gh-login, codex-login, …) ([src/cli-secret.mjs](../src/cli-secret.mjs)).
- `total-recall auth secret codex-login status [--nodes]` - Codex login across the mesh.
- `total-recall auth secret account-sync --remove-dead` - live key check (nightly task).
- `total-recall auth secret rotate-auto --due` - scheduled rotation (daily task).
- `total-recall auth agent list|login <agent>` - agent CLI sign-in.

## Pages

- Architecture: [Auth Plugin Architecture](architecture/auth-plugin.md), [Paired Devices and Device Keys](architecture/devices.md), [Agents Architecture](architecture/agents.md), [index](architecture/index.md)
- Workflows: [Secrets Sync](workflows/secrets-sync.md), [Codex ChatGPT Login Sync](workflows/codex-login.md), [Key Health and Scheduled Rotation](workflows/key-health-and-rotation.md), [index](workflows/index.md)
- Concepts: [Store Unlock and Typed Failures](concepts/store-unlock-and-failures.md), [index](concepts/index.md)
