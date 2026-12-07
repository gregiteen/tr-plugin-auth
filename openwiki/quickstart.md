---
title: Auth quickstart
description: Discover the Auth CLI and find the appropriate sign-in or credential workflow.
type: guide
tags: [auth, getting-started, cli]
---

# Auth quickstart

From a configured Total Recall host, start with command discovery and local status.

```sh
total-recall auth --help
total-recall auth secret --help
total-recall auth status --json
```

The help commands show the available operations. The status report inventories local passkey and Google configuration and sets `system.providerVerified: false`. `auth passkey list --json` lists registered passkey metadata. `auth google accounts --json` lists connection metadata. `auth secret list` reads store inventory. `auth probe` makes endpoint requests. [CLI](../cli.mjs) · [Secrets CLI](../src/cli-secret.mjs) · [Quick start and recorded help check](../docs/QUICKSTART.md)

| Goal | Start here |
| --- | --- |
| Sign in to the dashboard or recover account access | [Sign-in and recovery runbook](../docs/AUTH_SIGN_IN_RUNBOOK.md) and [current Auth architecture](architecture/auth-plugin.md). For Codex, use the dedicated workflow below. |
| Inspect an encrypted store or diagnose unlock | [Encrypted credential store](architecture/secrets-management.md) |
| Save or resolve a backend connection token | [Backend connection tokens](concepts/connection-tokens.md) |
| Pair a device or manage its access | [Paired device API](concepts/device-pairing.md) |
| Distribute granted credentials across nodes | [Secrets sync](workflows/secrets-sync.md) |
| Share an existing Codex ChatGPT login through Auth | [Codex ChatGPT login](workflows/codex-login.md) |
| Inspect or maintain provider keys | [Provider key health and rotation](workflows/key-health.md) |

See the [wiki index](index.md) for the full navigation.
