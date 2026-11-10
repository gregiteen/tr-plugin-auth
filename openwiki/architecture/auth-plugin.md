---
type: Auth Plugin Architecture  
title: Auth Plugin Architecture
description: Overview of the authentication plugin architecture, including core components and workflows for handling authentication mechanisms like OAuth and WebAuthn.
tags: [authentication, security, plugin]
sources:
  - id: openwiki-source-6e6e0516c7e2cc93dd718b69
    resource: repo://cli.mjs
  - id: openwiki-source-0990335ba4d04b0f27dc847b
    resource: repo://src/agent-login.mjs
  - id: openwiki-source-f25339a803fdc4e4056b5163
    resource: repo://src/google-oauth.mjs
generated: { by: "openwiki/0.7.3", at: "2026-11-08T04:00:57.773Z" }
verified:
  - by: openwiki/0.7.3
    at: 2026-11-09T22:34:23.461Z
---

## Overview

The auth plugin provides authentication capabilities for the system, supporting mechanisms like Google OAuth and WebAuthn passkeys. It handles user authentication flows, token management, and secure credential storage.

## Core Components

### Google OAuth

The Google OAuth component handles authentication via Google accounts. Key functionality includes:

- Generating OAuth consent URLs and handling the callback flow  
- Exchanging authorization codes for tokens  
- Securely storing and managing refresh tokens  
- Validating Google account emails against an allowlist

Evidence:  
<!-- openwiki: broken internal link [../src/google-oauth.mjs] file "../src/google-oauth.mjs" does not exist. Fix the href or restore the target, then delete this comment. -->
- [Google OAuth Implementation](../src/google-oauth.mjs)

### WebAuthn Passkeys 

The WebAuthn component manages passkey-based authentication:

- Registering new passkey credentials  
- Authenticating using existing passkeys  
- Storing credentials securely in the secrets vault

Example registration flow:
```mermaid
sequenceDiagram
    participant User
    participant Browser
    participant AuthPlugin
    participant Authenticator
    
    User->>Browser: Initiate passkey registration
    Browser->>AuthPlugin: Request registration options
    AuthPlugin->>Browser: Return registration options
    Browser->>Authenticator: Create new credential
    Authenticator->>Browser: New credential data
    Browser->>AuthPlugin: Submit credential data  
    AuthPlugin->>SecretsStore: Store new credential
    AuthPlugin->>Browser: Confirm registration success
```

### Agent Login

The agent login component handles authentication for agent CLIs. It supports:

- Generating consent URLs for OAuth flows  
- Relaying authorization codes back to the CLI  
- Running login probes to verify session status

Evidence:  
<!-- openwiki: broken internal link [../src/agent-login.mjs] file "../src/agent-login.mjs" does not exist. Fix the href or restore the target, then delete this comment. -->
- [Agent Login Implementation](../src/agent-login.mjs)

## Key Workflows

### OAuth Flow

1. Generate consent URL with random state parameter
2. Redirect user browser to Google login
3. Handle OAuth callback with authorization code  
4. Exchange code for access and refresh tokens
5. Verify user identity from Google profile
6. Store tokens securely in encrypted vault

### Credential Management

All credentials (OAuth tokens, passkeys) are stored securely in the secrets vault:

- Encrypted at rest using AES-256-GCM  
- Access controlled by permissions policies
- Lifecycle audited with metadata logging

## Error Handling

The plugin handles common authentication errors:

- Invalid OAuth state parameters
- Expired or revoked authorization 
- Unauthorized account access attempts
- Malformed credential data

Failure modes trigger appropriate user-visible errors while maintaining security boundaries.

## Configuration

The plugin is configured via environment variables:

- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`: OAuth credentials  
- `GOOGLE_REDIRECT_URI`: Callback URL  
- `GOOGLE_ALLOWED_EMAILS`: List of authorized emails
- `BRAIN_DIR`: Path to secrets vault directory

Evidence:  
<!-- openwiki: broken internal link [../cli.mjs] file "../cli.mjs" does not exist. Fix the href or restore the target, then delete this comment. -->
- [Configuration Handling](../cli.mjs)

## Security Considerations

- All tokens and credentials are encrypted at rest
- State parameters use cryptographically strong random values
- HTTPS is required for OAuth callbacks
- Email allowlisting prevents unauthorized account access
- Fail-secure design defends against credential compromise

---
