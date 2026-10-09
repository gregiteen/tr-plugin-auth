# Auth Plugin (`tr-plugin-auth`)

Total Recall authentication plugin delivering biometric Passkey (FIDO2 WebAuthn) and Google OAuth2 integration.

## Capabilities

- **Passkey WebAuthn**: Touch ID, Face ID, Windows Hello, and hardware security key authentication.
- **Google OAuth2**: Single sign-on flow for Google Cloud credentials.
- **Winamp-Style Card Face**: Skinnable component (`tr-auth-card`) with live telemetry and EQ meters.
- **200 cURL Probe**: Health and status verification across active endpoints.
- **Secrets Management**: Dynamic storage and auto-rotation options for credentials.

## CLI Usage

```bash
# Inspect authentication status
total-recall auth status [--json]

# Manage Passkey credentials
total-recall auth passkey list

# Inspect Google OAuth2 configuration
total-recall auth google

# Execute HTTP 200 health check
total-recall auth probe

# Inspect session token parameters
total-recall auth session
```
