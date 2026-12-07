---
title: Backend connection tokens
description: Describe how Auth binds a saved backend token to one explicit HTTP or HTTPS origin.
type: concept
tags: [auth, configuration, connection-tokens]
---

# Backend connection tokens

`saveConnectionToken({ brainDir, url, token })` requires an explicit Auth store and a non-empty token. It stores `TOTAL_RECALL_TOKEN` and its `bound_origin` in one update and returns the key name and origin. The same parser validates `bound_origin` when written through secret metadata. [Configuration](../../src/configuration.mjs) · [Store metadata](../../src/secrets-store.mjs)

The parser requires an explicit `http://` or `https://` authority. It rejects userinfo, encoded or wildcard authorities, trailing empty ports, whitespace, backslashes, control characters and IPv4 spellings that URL parsing would repair. The origin uses the normalized scheme, hostname and effective port. Paths, queries and fragments are outside the binding. [Origin parser](../../src/credential-origin.mjs) · [Connection tests](../../test/configuration-connection.spec.mjs)

## Resolution and legacy files

1. `connectionToken({ brainDir, url, legacyBrainJson })` returns `origin-mismatch` immediately when an explicit URL is invalid. With valid input, Auth loads the selected encrypted store first and propagates unlock or decryption failures.
2. `legacyBrainJson` is an ordered list of absolute `brain.json` paths. The reader accepts a standalone regular file, excluding symlinks and files with multiple hard links. The first readable object with a valid URL supplies the configured origin and its own optional token.
3. The explicit URL takes precedence over the configured origin. An Auth token is returned only if its stored binding matches the requested origin. If Auth supplies no eligible token, the selected legacy file can supply its token for that file's own origin. The read leaves legacy data in place.
4. If no token qualifies, the result includes a null token with a reason such as `no-configured-endpoint`, `no-saved-token`, `token-unbound` or `origin-mismatch`. `assertLegacyTokenNotRebound({ file, url })` refuses a change of origin while the file holds a legacy token.

[Configuration and legacy lookup](../../src/configuration.mjs) · [Origin and compatibility fixtures](../../test/configuration-connection.spec.mjs)
