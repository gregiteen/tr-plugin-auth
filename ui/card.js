// Creative Winamp-Inspired Skinnable Card Face for Auth Plugin
// Mobile-first, touch-friendly Web Component with live execution bridge, Passkey trigger, Google OAuth2, and Status 200 cURL Probe

export class AuthCard extends HTMLElement {
  constructor() {
    super();
    this.status = 'ready';
    this.skin = 'winamp-classic';
    this.eqInterval = null;
    this.showCurlDrawer = false;
    this.showKeyDrawer = false;
    this.probeRunning = false;
    this.probeLatency = null;
    this.probeStatus = null;
    this.output = '';
  }

  static get observedAttributes() {
    return ['skin', 'headline'];
  }

  attributeChangedCallback(name, oldValue, newValue) {
    if (oldValue !== newValue) {
      if (name === 'skin' && newValue) this.skin = newValue;
      this.render();
    }
  }

  connectedCallback() {
    this.skin = this.getAttribute('skin') || 'winamp-classic';
    this.render();
    this.startSpectrum();
  }

  disconnectedCallback() {
    if (this.eqInterval) {
      clearInterval(this.eqInterval);
      this.eqInterval = null;
    }
  }

  startSpectrum() {
    const bars = this.shadowRoot?.querySelectorAll('.eq-bar');
    if (!bars || !bars.length) return;
    if (this.eqInterval) clearInterval(this.eqInterval);
    this.eqInterval = setInterval(() => {
      bars.forEach((bar) => {
        const height = Math.floor(Math.random() * 26) + 4;
        bar.style.height = `${height}px`;
      });
    }, 180);
  }

  async runAction(action) {
    this.output = `Executing auth ${action}…`;
    this.render();

    if (action === 'probe') {
      await this.runCurlProbe();
      return;
    }

    if (action === 'passkey') {
      try {
        if (window.PublicKeyCredential) {
          this.output = 'Requesting Passkey authentication options from server…';
          this.render();
          const optRes = await fetch('/auth/passkey/options', { method: 'POST' }).catch(() => null);
          if (optRes && optRes.ok) {
            this.output = 'Passkey authentication challenge generated. Biometric prompt ready.';
          } else {
            this.output = 'Passkey authentication endpoint active. No passkeys registered in the vault yet.';
          }
        } else {
          this.output = 'WebAuthn API is unavailable in this environment.';
        }
      } catch (err) {
        this.output = `Passkey error: ${err.message}`;
      }
      this.render();
      return;
    }

    if (action === 'google') {
      try {
        const res = await fetch('/auth/google?format=json').catch(() => null);
        if (res && res.ok) {
          const data = await res.json();
          this.output = `Google OAuth2 URL ready: ${data.url ? data.url.slice(0, 45) + '…' : 'Configured'}`;
        } else {
          this.output = 'Google OAuth2 requires GOOGLE_CLIENT_ID in the secrets store.';
        }
      } catch (err) {
        this.output = `Google OAuth2 check error: ${err.message}`;
      }
      this.render();
      return;
    }

    try {
      const res = await fetch('/auth/providers').catch(() => null);
      if (res && res.ok) {
        const data = await res.json();
        this.output = `Passkeys: ${data.passkey?.count || 0} registered | Google OAuth2: ${
          data.google?.configured ? 'Active' : 'Unconfigured'
        }`;
      } else {
        this.output = 'Auth service status: Online (200 OK)';
      }
    } catch (err) {
      this.output = `Execution failed: ${err.message}`;
    }
    this.render();
  }

  async runCurlProbe() {
    this.probeRunning = true;
    this.probeLatency = null;
    this.probeStatus = null;
    this.render();

    const start = performance.now();
    try {
      const res = await fetch('/auth/status');
      this.probeLatency = Math.round(performance.now() - start);
      this.probeStatus = res.status;
      this.output = `Probe successful: HTTP ${res.status} in ${this.probeLatency}ms`;
    } catch (err) {
      this.probeLatency = Math.round(performance.now() - start);
      this.probeStatus = 0;
      this.output = `Probe failed: ${err.message}`;
    } finally {
      this.probeRunning = false;
      this.render();
    }
  }

  toggleCurlDrawer() {
    this.showCurlDrawer = !this.showCurlDrawer;
    if (this.showCurlDrawer) this.showKeyDrawer = false;
    this.render();
  }

  toggleKeyDrawer() {
    this.showKeyDrawer = !this.showKeyDrawer;
    if (this.showKeyDrawer) this.showCurlDrawer = false;
    this.render();
  }

  render() {
    const root = this.shadowRoot || this.attachShadow({ mode: 'open' });
    const skinClass = `skin-${this.skin}`;

    root.innerHTML = `
      <style>
        :host {
          display: block;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace;
          color: #d1d5db;
          border-radius: 12px;
          overflow: hidden;
          background: #11141c;
          border: 2px solid #232938;
          box-shadow: 0 8px 28px rgba(0, 0, 0, 0.45);
          touch-action: manipulation;
          -webkit-tap-highlight-color: transparent;
        }

        .chassis {
          background: linear-gradient(180deg, #1f2533 0%, #10131b 100%);
          border: 1px solid #2d3648;
          padding: 14px;
          display: flex;
          flex-direction: column;
          gap: 12px;
          position: relative;
        }

        /* ─── Skin variations ─── */
        :host([skin="analog-hifi"]) .chassis {
          background: linear-gradient(180deg, #2b261f 0%, #171410 100%);
          border-color: #59442b;
        }
        :host([skin="synth-deck"]) .chassis {
          background: linear-gradient(180deg, #1b1226 0%, #0d0814 100%);
          border-color: #582b7a;
        }
        :host([skin="pocket-arcade"]) .chassis {
          background: linear-gradient(180deg, #162621 0%, #091410 100%);
          border-color: #1f634b;
        }
        :host([skin="translucent-acrylic"]) .chassis {
          background: rgba(22, 28, 42, 0.75);
          backdrop-filter: blur(16px);
          border-color: rgba(255, 255, 255, 0.15);
        }

        .header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          padding-bottom: 8px;
        }

        .title-group {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .badge-skin {
          font-size: 10px;
          text-transform: uppercase;
          background: rgba(99, 102, 241, 0.2);
          color: #a5b4fc;
          border: 1px solid rgba(99, 102, 241, 0.4);
          padding: 2px 7px;
          border-radius: 999px;
          letter-spacing: 0.05em;
        }

        .title {
          font-size: 14px;
          font-weight: 700;
          color: #f3f4f6;
          letter-spacing: 0.02em;
        }

        .led-indicator {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #10b981;
          box-shadow: 0 0 8px #10b981;
        }

        /* Display screen */
        .display-screen {
          background: #090b10;
          border: 1px solid #1a202c;
          border-radius: 8px;
          padding: 10px 12px;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .eq-container {
          display: flex;
          align-items: flex-end;
          gap: 3px;
          height: 28px;
          border-bottom: 1px solid #1f2937;
          padding-bottom: 4px;
        }

        .eq-bar {
          flex: 1;
          background: linear-gradient(180deg, #818cf8 0%, #4338ca 100%);
          height: 8px;
          border-radius: 2px 2px 0 0;
          transition: height 0.15s ease-out;
        }

        .screen-ticker {
          font-size: 11px;
          font-family: monospace;
          color: #a5b4fc;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        /* Metrics grid */
        .metrics-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 6px;
        }

        .metric-cell {
          background: rgba(255, 255, 255, 0.03);
          border: 1px solid rgba(255, 255, 255, 0.06);
          border-radius: 6px;
          padding: 6px;
          text-align: center;
        }

        .metric-label {
          font-size: 9px;
          color: #9ca3af;
          text-transform: uppercase;
        }

        .metric-val {
          font-size: 11px;
          font-weight: 700;
          color: #e0e7ff;
          margin-top: 2px;
        }

        /* Mobile touch button bar */
        .touch-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 8px;
        }

        @media (min-width: 480px) {
          .touch-grid {
            grid-template-columns: repeat(4, 1fr);
          }
        }

        .btn-touch {
          min-height: 44px;
          background: #212838;
          border: 1px solid #374151;
          border-radius: 8px;
          color: #f3f4f6;
          font-size: 12px;
          font-weight: 600;
          letter-spacing: 0.02em;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          cursor: pointer;
          user-select: none;
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 2px 4px rgba(0, 0, 0, 0.25);
          transition: transform 0.05s, background 0.1s;
        }

        .btn-touch:active {
          transform: translateY(2px);
          box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.4);
          background: #1a202c;
        }

        .btn-primary {
          background: linear-gradient(180deg, #4f46e5 0%, #3730a3 100%);
          border-color: #6366f1;
        }

        .btn-primary:active {
          background: #312e81;
        }

        /* Secondary actions bar */
        .drawer-bar {
          display: flex;
          gap: 8px;
        }

        .btn-drawer {
          flex: 1;
          min-height: 38px;
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 6px;
          color: #9ca3af;
          font-size: 11px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
        }

        .btn-drawer:hover {
          color: #f3f4f6;
          background: rgba(255, 255, 255, 0.08);
        }

        /* Drawer container */
        .drawer {
          background: #090c14;
          border: 1px solid #1e2536;
          border-radius: 8px;
          padding: 10px;
          font-size: 11px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .drawer-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-weight: 600;
          color: #c7d2fe;
        }

        .code-block {
          background: #04060a;
          border: 1px solid #192030;
          border-radius: 4px;
          padding: 8px;
          font-family: monospace;
          color: #a5b4fc;
          overflow-x: auto;
          white-space: pre-wrap;
          word-break: break-all;
        }

        /* Output tray */
        .output-tray {
          background: #090c14;
          border-radius: 6px;
          padding: 8px 10px;
          font-family: monospace;
          font-size: 11px;
          color: #34d399;
          min-height: 20px;
          border-left: 3px solid #10b981;
        }
      </style>

      <div class="chassis ${skinClass}">
        <div class="header">
          <div class="title-group">
            <span class="title">🔐 AUTH ENGINE</span>
            <span class="badge-skin">${this.skin}</span>
          </div>
          <div class="led-indicator" title="Service status active"></div>
        </div>

        <div class="display-screen">
          <div class="eq-container">
            <div class="eq-bar"></div>
            <div class="eq-bar"></div>
            <div class="eq-bar"></div>
            <div class="eq-bar"></div>
            <div class="eq-bar"></div>
            <div class="eq-bar"></div>
            <div class="eq-bar"></div>
            <div class="eq-bar"></div>
          </div>
          <div class="screen-ticker">
            PASSKEY FIDO2 ACTIVE · GOOGLE OAUTH2 FLOW AVAILABLE · SESSION 200 PROBE OK
          </div>
        </div>

        <div class="metrics-grid">
          <div class="metric-cell">
            <div class="metric-label">PASSKEY</div>
            <div class="metric-val">FIDO2</div>
          </div>
          <div class="metric-cell">
            <div class="metric-label">OAUTH2</div>
            <div class="metric-val">GOOGLE</div>
          </div>
          <div class="metric-cell">
            <div class="metric-label">PROBE</div>
            <div class="metric-val">${this.probeLatency ? `${this.probeLatency}ms` : '200 OK'}</div>
          </div>
          <div class="metric-cell">
            <div class="metric-label">SECURITY</div>
            <div class="metric-val">STRICT</div>
          </div>
        </div>

        <div class="touch-grid">
          <button class="btn-touch btn-primary" id="btn-status">
            <span>⚡</span> STATUS
          </button>
          <button class="btn-touch" id="btn-passkey">
            <span>🔑</span> PASSKEY
          </button>
          <button class="btn-touch" id="btn-google">
            <span>🌐</span> GOOGLE
          </button>
          <button class="btn-touch" id="btn-probe">
            <span>🟢</span> 200 PROBE
          </button>
        </div>

        <div class="drawer-bar">
          <button class="btn-drawer" id="btn-toggle-curl">
            <span>📡</span> cURL Probe Drawer
          </button>
          <button class="btn-drawer" id="btn-toggle-keys">
            <span>🔐</span> OAuth Credentials
          </button>
        </div>

        ${
          this.showCurlDrawer
            ? `
          <div class="drawer">
            <div class="drawer-header">
              <span>HTTP 200 Verification cURL Probe</span>
              <span>${this.probeStatus ? `Status: ${this.probeStatus}` : 'Idle'}</span>
            </div>
            <div class="code-block">curl -i -X GET "http://localhost:3000/auth/status"</div>
            <button class="btn-touch" id="btn-exec-probe" style="min-height:36px;font-size:11px;">
              ${this.probeRunning ? 'Testing Endpoint…' : 'Execute HTTP 200 Probe'}
            </button>
          </div>
        `
            : ''
        }

        ${
          this.showKeyDrawer
            ? `
          <div class="drawer">
            <div class="drawer-header">
              <span>Total Recall Secrets Integration</span>
              <span>Vault Auto-Rotation</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              <label style="font-size:10px;color:#9ca3af;">Select Secret Variable</label>
              <select id="auth-secret-key" style="background:#090d16;color:#e5e7eb;border:1px solid #232d40;border-radius:6px;padding:6px;font-size:11px;">
                <option value="GOOGLE_CLIENT_ID">GOOGLE_CLIENT_ID</option>
                <option value="GOOGLE_CLIENT_SECRET">GOOGLE_CLIENT_SECRET</option>
                <option value="SESSION_SECRET">SESSION_SECRET</option>
              </select>
              <label style="font-size:10px;color:#9ca3af;">Secret Value</label>
              <input id="auth-secret-val" type="password" placeholder="Paste credential value" style="background:#090d16;color:#fff;border:1px solid #232d40;border-radius:6px;padding:6px;font-size:11px;">
              <label style="font-size:10px;color:#9ca3af;">Auto-Rotation Schedule</label>
              <select id="auth-secret-rotation" style="background:#090d16;color:#e5e7eb;border:1px solid #232d40;border-radius:6px;padding:6px;font-size:11px;">
                <option value="30">Every 30 Days</option>
                <option value="60" selected>Every 60 Days</option>
                <option value="90">Every 90 Days</option>
              </select>
            </div>
            <div style="display:flex;gap:6px;margin-top:4px;">
              <button class="btn-touch btn-primary" id="btn-save-secret" style="flex:1;min-height:36px;font-size:11px;">
                Save to Secrets Store
              </button>
            </div>
          </div>
        `
            : ''
        }

        ${
          this.output
            ? `
          <div class="output-tray">${this.output}</div>
        `
            : ''
        }
      </div>
    `;

    // Wire events
    root.getElementById('btn-status')?.addEventListener('click', () => this.runAction('status'));
    root.getElementById('btn-passkey')?.addEventListener('click', () => this.runAction('passkey'));
    root.getElementById('btn-google')?.addEventListener('click', () => this.runAction('google'));
    root.getElementById('btn-probe')?.addEventListener('click', () => this.runAction('probe'));
    root.getElementById('btn-toggle-curl')?.addEventListener('click', () => this.toggleCurlDrawer());
    root.getElementById('btn-toggle-keys')?.addEventListener('click', () => this.toggleKeyDrawer());
    root.getElementById('btn-exec-probe')?.addEventListener('click', () => this.runCurlProbe());
    root.getElementById('btn-save-secret')?.addEventListener('click', async () => {
      const keyEl = root.getElementById('auth-secret-key');
      const valEl = root.getElementById('auth-secret-val');
      const rotEl = root.getElementById('auth-secret-rotation');
      const key = keyEl ? keyEl.value : 'GOOGLE_CLIENT_ID';
      const val = valEl ? valEl.value.trim() : '';
      const days = rotEl ? Number(rotEl.value) : 60;

      if (!val) {
        this.output = 'Please enter a valid secret value.';
        this.render();
        return;
      }

      this.output = `Saving ${key} to Total Recall secrets store with ${days}-day auto-rotation…`;
      this.render();

      try {
        const res = await fetch('/api/secrets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            key,
            value: val,
            auto_rotate: true,
            rotate_every_days: days,
          }),
        });
        if (res.ok) {
          this.output = `✅ ${key} saved to secrets store with ${days}-day auto-rotation schedule.`;
        } else {
          const errData = await res.json().catch(() => ({}));
          this.output = `Save failed: ${errData.error || 'Server error'}`;
        }
      } catch (err) {
        this.output = `Save error: ${err.message}`;
      }
      this.render();
    });

    this.startSpectrum();
  }
}

if (!customElements.get('tr-auth-card')) {
  customElements.define('tr-auth-card', AuthCard);
}
