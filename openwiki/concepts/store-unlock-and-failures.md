---
title: Store Unlock and Typed Failures
description: How Auth finds the master password (Keychain, env file, launch agent) and which typed AuthStoreError codes it raises when the encrypted store cannot be read.
type: concept
tags: [secrets, keychain, unlock, errors]
---

# Store Unlock and Typed Failures

Source: [src/secrets-gateway.mjs](../../src/secrets-gateway.mjs), [src/secrets-keychain.mjs](../../src/secrets-keychain.mjs), [src/store-failure.mjs](../../src/store-failure.mjs), [src/secrets-store.mjs](../../src/secrets-store.mjs), tests [test/secrets-password.spec.mjs](../../test/secrets-password.spec.mjs), [test/decision-credential-readiness.spec.mjs](../../test/decision-credential-readiness.spec.mjs).

## Where the password comes from

`secretsPassword()` tries, in order:

1. `TR_SECRETS_PASSWORD` or `TR_MASTER_PASSWORD` in the environment;
2. the macOS Keychain (skipped when `TR_SECRETS_NO_KEYCHAIN=1`; service `TR_SECRETS_KEYCHAIN_SERVICE` or the default, account `USER`);
3. the host env file (`readTrEnvFilePassword`: `TR_ENV_FILE`, else `~/.agent/tr.env`);
4. the owner-only launch agent plist (`readTrLaunchAgentPassword`).

If none answered, it asks the Keychain once more with 3 attempts before concluding there is no password.

## Loaded-machine handling

- **Keychain** (`readKeychainPassword`): runs `/usr/bin/security find-generic-password … -w` with a timeout of `10 s × attempt` (3 attempts by default, 250 ms × attempt pause). Only exit status 44 (`errSecItemNotFound`) is a final "no entry"; any other failure is retried and then reported through `onUnavailable`.
- **Launch agent**: an XML plist is parsed in process (`xmlLaunchAgentPassword`); only a helper (`plutil`) that never answered is retried, with timeouts of 5 s × attempt. A real "no such key" answer is final.

## Typed failures

`loadSecrets(brainDir, { requireReady: true })` and `getSecret(..., { requireReady: true })` (also `listSecretsMeta`) raise `AuthStoreError` with a safe message, `code` and `stage`, so native messages with private paths never cross plugin boundaries:

| Code | Stage | Meaning |
| --- | --- | --- |
| `auth_store_uninitialized` | `store_read` | Store file missing (ENOENT). |
| `auth_store_unreadable` | `store_read` | Store file could not be read. |
| `auth_store_locked` | `store_unlock` | No master password found. |
| `auth_carrier_unavailable` | `store_unlock` | A carrier (Keychain/launch agent) did not answer, as opposed to having no entry. |
| `auth_store_format_refused` | `store_read` | Plaintext store refused. |
| `auth_store_decrypt_failed` | `store_decrypt` | Decryption failed. |
| `auth_audit_busy` | `credential_audit` | Audit state guard timed out. |
| `auth_audit_unavailable` | `credential_audit` | The read audit could not be recorded. |

Without `requireReady`, `loadSecrets` keeps its older behavior: a missing store returns `{}` and failures throw plain errors.

Related: [Auth Plugin Architecture](../architecture/auth-plugin.md).
