---
title: Encrypted credential store
description: Describe Auth store selection, password carrier precedence, and machine-readable readiness failures.
type: architecture
tags: [auth, encryption, keychain, credentials]
---

# Encrypted credential store

The host selector uses `TR_SECRETS_BRAIN`, then the disposable test override `_TR_TEST_BRAIN_DIR`, then `<agent-root>/skills/total-recall`. The agent root defaults to `~/.agent` and supports the test override `_TR_TEST_AGENT_DIR`. A caller's content brain is independent of this selector. Given a store directory, the gateway uses `<brain>/config/secrets.enc`, or `<brain>/secrets.enc` if the path ends in `.agent`. The ciphertext uses scrypt-derived AES-256-GCM and normal writes use mode `0600`. [Host selector](../../src/host-secrets-store.mjs) · [Gateway](../../src/secrets-gateway.mjs) · [Cryptography](../../src/crypto.mjs)

## Unlock carriers

1. Process `TR_SECRETS_PASSWORD`, then `TR_MASTER_PASSWORD`.
2. The macOS Keychain generic password for the current user, with service `total-recall-secrets` by default. `TR_SECRETS_KEYCHAIN_SERVICE` overrides the service and `TR_SECRETS_NO_KEYCHAIN=1` disables the lookup. Exit status `44` means the item is absent. Other failures are retried. The gateway can retry with longer waits if the file carriers do not supply a password.
3. The owned environment file at `TR_ENV_FILE` or `~/.agent/tr.env`, containing `TR_SECRETS_PASSWORD`.
4. On macOS, the owned LaunchAgent at `TR_SECRETS_LAUNCH_AGENT` or `~/Library/LaunchAgents/com.totalrecall.brain.plist`, unless `TR_SECRETS_NO_HOST_CARRIER=1`. Auth reads `EnvironmentVariables.TR_SECRETS_PASSWORD` directly from an XML plist when available. It falls back to `plutil` and retries a helper that gives no answer.

Both file carriers require an owned regular file with no group or other access in an owned directory without group or other write permission. `total-recall auth secret carriers --json` reports ambient exports by file and line and whether an owner-only carrier is present. `--remove-ambient` edits the exporting files only after checking that the carrier holds the same password. [Gateway](../../src/secrets-gateway.mjs) · [Keychain reader](../../src/secrets-keychain.mjs) · [Carrier inspection](../../src/secrets-carriers.mjs) · [CLI](../../src/cli-secret.mjs)

## Readiness errors

The asynchronous native `loadSecrets`, `listSecretsMeta` and `getSecret` calls support `{ requireReady: true }`. With this option, missing ciphertext is an initialization error. After a successful store read, `getSecret` reports an absent key as `{ found: false, key }`. It audits a found key before returning its value. [Gateway](../../src/secrets-gateway.mjs) · [Store API](../../src/secrets-store.mjs) · [Readiness tests](../../test/decision-credential-readiness.spec.mjs)

| Stage | `AuthStoreError.code` | Meaning |
| --- | --- | --- |
| `store_read` | `auth_store_uninitialized`, `auth_store_unreadable`, `auth_store_format_refused` | Missing file, failed read, or refused plaintext store |
| `store_unlock` | `auth_store_locked`, `auth_carrier_unavailable` | No password supplied, or a Keychain failure left the store without a password |
| `store_decrypt` | `auth_store_decrypt_failed` | Ciphertext could not be decrypted |
| `credential_audit` | `auth_audit_busy`, `auth_audit_unavailable` | The audited value read could not acquire the state guard or otherwise could not record the audit |

The code and stage are accompanied by fixed messages suitable for propagation across plugin boundaries. Default reads preserve the empty-store behavior when the encrypted file is absent. [Failure definitions](../../src/store-failure.mjs) · [Gateway](../../src/secrets-gateway.mjs) · [Store API](../../src/secrets-store.mjs)

## Link Agent Wallet integration — 2026-12-12

Planned Link OAuth grant lifecycle: separate from Stripe merchant keys, payment-only by default, protected storage and refresh, revocation and redaction. The native CLI proof is not a completed Auth adapter; do not propagate plaintext Link tokens or card data.

## December 12 — Auth-owned Link lifecycle and operator-reviewed Accounting evidence

Native Link session remains in the official CLI protected store; Auth owns the redacted lifecycle. Commands: total-recall auth link-status --json, total-recall auth link-connect --json, total-recall auth link-disconnect --json. No remote revocation claim; use https://app.link.com/connections for grant management. Do not export payment credentials.
