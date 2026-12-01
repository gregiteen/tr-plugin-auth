# Auth & Secrets quick start

Manage scoped Total Recall API access, passkeys and dashboard sign-in. Integrations resolve credentials through the host’s Auth owner.

[Plugin overview](../README.md)

## Prerequisites and limits

A compatible installed host and authorized operator access are needed for native account operations. Provider sign-in also needs its provider configuration and a browser. Showing local configuration cannot verify that a provider accepts sign-in.

## First workflow

```sh
total-recall auth --help
```

The usage menu lists passkeys, dashboard password operations, Google OAuth and scoped keys. This installs nothing and requires no configured credentials.

## Next workflow

```sh
total-recall auth status --json
```

An authorized operator on a configured host can inspect local passkey counts and Google configuration. The response reports `providerVerified: false` for this inventory. Use the dashboard’s Auth & Secrets screen for a separately authorized sign-in setup. Credential values belong in the owner-controlled entry flow, and status metadata should stay local.

## Local verification

Executed `total-recall auth --help` on the Mac. Installed command help only; exit 0.

Only command discovery was exercised. Account or provider readiness needs separately authorized Auth access.

The image shows captured CLI or test output in a local viewer. Temporary paths may be abbreviated.

![Actual Auth & Secrets command output](evidence/quickstart-cli.png)
