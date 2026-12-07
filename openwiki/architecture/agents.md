---
title: Agent sign-in
description: Describe the Auth plugin's native agent sign-in bridge and its relationship to mesh login projection.
type: architecture
tags: [auth, agents, antigravity, codex]
---

# Agent sign-in

`total-recall auth agent list [--json]` lists the terminal bridge profiles. The only profile is Antigravity (`agy`), with consent at `accounts.google.com` and a native `agy models` login probe. `total-recall auth agent login agy` invokes the Python PTY helper and verifies the login by rerunning the probe. The bridge accepts `--code <code>`, `--code-file <path>` and `--url-file <path>`. The manifest declares the agent command as sensitive output. [CLI](../../cli.mjs) · [Agent bridge](../../src/agent-login.mjs) · [PTY helper](../../scripts/agent-login-pty.py) · [Manifest](../../plugin.json)

Codex sign-in begins in the native `codex login` flow. `total-recall auth agent codex-login` is an alias of `total-recall auth secret codex-login` for adopting, refreshing and projecting an existing file-backed ChatGPT login. It uses the [Codex mesh workflow](../workflows/codex-login.md). GitHub CLI projection uses `auth secret gh-login` through [secrets sync](../workflows/secrets-sync.md). [CLI dispatch](../../cli.mjs) · [Codex CLI](../../src/cli-codex-login.mjs) · [Mesh sync](../../src/secrets-sync.mjs)

The agent directory and runtime modules re-export the corresponding Total Recall host functions. The general-purpose skills system described on earlier versions of this page lives outside Auth's agent sign-in implementation. [Agent directory adapter](../../src/agent-dir.mjs) · [Runtime adapter](../../src/runtime.mjs)
