---
type: plugin_record
title: Auth & Secrets
description: "Hardware WebAuthn biometric FIDO2 passkeys, OAuth session security, and access control."
timestamp: "2026-10-21T20:42:59.723Z"
plugin_id: auth
version: 1.0.1
category: plugins
use_cases:
  - security
  - developer-tools
tags:
  - plugin
  - security
  - developer-tools
scope: project
shared: false
public_shared: false
source:
  kind: local
  ref: /Users/gregoryiteen/github/total-recall/scaffold/.agent/skills/total-recall/plugins/auth
sha256: 03059d9e1ef921964ec10d6a3f2eaf64922bea5b1061466550dc064398530fb5
installed_at: "2026-10-21T20:42:59.723Z"
branding:
  name: Auth & Secrets
  color: "#10b981"
  badge: FIDO2 Vault
  font: chivo-mono
configuration:
runtime_enabled: true
task_runs:
locked: false
secrets:
  - key: GOOGLE_CLIENT_ID
    description: Google OAuth2 Client ID from Google Cloud Console
    required: false
  - key: GOOGLE_CLIENT_SECRET
    description: Google OAuth2 Client Secret
    required: false
  - key: SESSION_SECRET
    description: Auth-owned encrypted session signing key; explicit auth rotation or password setup required
    required: false
  - key: COLLAB_SESSION_SECRET
    required: false
    description: Auth-owned isolated collaboration token signing key
  - key: GOOGLE_REDIRECT_URI
    description: Trusted registered OAuth callback URI ending in /auth/google/callback
    required: false
  - key: GOOGLE_ALLOWED_EMAILS
    description: Explicit dashboard Google account allowlist (comma-separated verified emails)
    required: false
commands:
  - status
  - audit
  - rotate
  - passkey
  - google
  - probe
  - session
  - secret
  - password
  - key
---
# Auth & Secrets

Hardware WebAuthn biometric FIDO2 passkeys, OAuth session security, and access control.

## Use Cases
- security
- developer-tools

## CLI Subcommands
- `status`: Display auth system status and active providers
- `audit`: Audit permissions, session secrets, and credential integrity
- `rotate`: Generate and securely rotate SESSION_SECRET in store
- `passkey`: Manage FIDO2 WebAuthn passkeys
- `google`: Google OAuth status, connect, accounts, refresh and verified disconnect
- `probe`: Run HTTP 200 health verification probe
- `session`: Inspect active session tokens
- `secret`: Manage and inspect auth secrets in the Total Recall store
- `password`: Set dashboard password through encrypted auth store: set --stdin [--force-reset]
- `key`: Issue, list, revoke and audit scoped tokens; inspect and update role policy

## Authentication & Secrets
- `GOOGLE_CLIENT_ID`: Google OAuth2 Client ID from Google Cloud Console (optional)
- `GOOGLE_CLIENT_SECRET`: Google OAuth2 Client Secret (optional)
- `SESSION_SECRET`: Auth-owned encrypted session signing key; explicit auth rotation or password setup required (optional)
- `COLLAB_SESSION_SECRET`: Auth-owned isolated collaboration token signing key (optional)
- `GOOGLE_REDIRECT_URI`: Trusted registered OAuth callback URI ending in /auth/google/callback (optional)
- `GOOGLE_ALLOWED_EMAILS`: Explicit dashboard Google account allowlist (comma-separated verified emails) (optional)
