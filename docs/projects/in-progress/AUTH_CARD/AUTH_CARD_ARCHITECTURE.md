# AUTH_CARD — Technical Architecture

> **Project Prefix**: `AUTH_CARD`
> **Kanban State**: 🏗️ In Progress
> **Author**: Antigravity
> **Date**: 2026-10-25
> **Audit Reference**: `docs/projects/in-progress/AUTH_CARD/AUTH_CARD_AUDIT.md`
> **PRD Reference**: `docs/projects/in-progress/AUTH_CARD/AUTH_CARD_PRD.md`

---

## 1. System Overview
`<tr-auth-card>` encapsulates authentication status and secret metadata management within a custom element. The component interacts with the backend strictly through the Total Recall host bridge (`this.host.run(action, args)`).

```mermaid
flowchart TD
  Host["Dashboard Host"] --> Card["tr-auth-card Custom Element"]
  Card --> ScreenRouter["Screen Router (Passkeys, Google, Secrets, Audit)"]
  ScreenRouter --> HostBridge["host.run('status' | 'audit' | 'secret')"]
  HostBridge --> AuthCLI["Auth Plugin CLI Runtime"]
  AuthCLI --> Enclave["Encrypted Secrets Enclave & Key Stores"]
  Enclave --> Response["Audit & Metadata Response"]
  Response --> SafeRenderer["Sanitized Renderer (Zero Plaintext Secrets)"]
  SafeRenderer --> ShadowDOM["Shadow DOM Presentation Layer"]
```

## 2. Design Tokens & Styling Architecture
The component implements an Emerald Enclave visual palette:

```css
:host {
  --face-bg: #031e17;
  --face-bg-subtle: #064e3b;
  --face-bg-surface: #02120e;
  --face-accent: #10b981;
  --face-accent-hover: #34d399;
  --face-accent-glow: rgba(16, 185, 129, 0.25);
  --face-border-subtle: rgba(16, 185, 129, 0.3);
  --face-text: #ecfdf5;
  --face-text-muted: #a7f3d0;
  --face-text-heading: #d1fae5;
  --face-ok: #059669;
  --face-warn: #d97706;
  --face-danger: #dc2626;
}
```

Host tokens `--text-primary` and `--border` override default face variables when present in the parent application context.

## 3. Screen Routing
- **Passkeys**: WebAuthn authenticator credentials and biometric registration state.
- **Google OAuth**: Google identity tokens, expiration timestamps, and manual sync controls.
- **Secrets Enclave**: Enclave seal status, total key count, and rotation horizon schedule.
- **Audit & Sessions**: Cryptographic baseline verification and active session telemetry.

## 4. Trust Boundaries & Invariants
- Zero plaintext secret values ever enter the DOM.
- Passwords and recovery keys are never accepted through component inputs.
- Failures clear operational status rows and display informative alerts.

## Auth CLI and runtime acceptance — 2026-11-05

Route CLI, authenticated routes and card actions to the single auth owner. Use the host store selector for shared credentials, native scoped operations for keys and session state, and the store's opaque ciphertext adapter. Keep WebAuthn challenge verification in the browser/server exchange. Accept secret input through the approved sensitive channel and pass back redacted status. An independent app integration must document its own actual dependency boundary before claiming a standalone brick.

Derive Google configuration and availability from the same host-store service and evaluate the current allowlist again when verified identity returns. Passkey registration and login use the selected dashboard brain's credential registry. Keep initial setup on its separate trusted loopback path and require the dashboard session type before password rotation.
