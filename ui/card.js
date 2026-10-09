// Who Dis? — Bespoke Integration Console
// Real functional Web Component connected via host.run to underlying CLI

export class AuthCard extends HTMLElement {
  constructor() {
    super();
    this.status = 'READY';
    this.output = '';
    this.busyCmd = null;
    this.lastData = null;
  }

  connectedCallback() {
    this.render();
    if (this.host && typeof this.host.run === 'function') {
      this.execute('status', ["--json"]);
    }
  }

  async execute(subcommand, args = []) {
    if (!this.host) {
      this.output = 'Host interface unavailable in current context';
      this.render();
      return;
    }

    this.busyCmd = subcommand;
    this.status = 'BUSY';
    this.render();

    try {
      const res = await this.host.run(subcommand, args);
      this.lastData = res;
      this.status = 'ONLINE';
      this.output = typeof res === 'string' ? res : JSON.stringify(res, null, 2);
    } catch (err) {
      this.status = 'ERROR';
      this.output = err.message || 'Operation failed';
    } finally {
      this.busyCmd = null;
      this.render();
    }
  }

  render() {
    const root = this.shadowRoot || this.attachShadow({ mode: 'open' });
    const styles = "\n      :host {\n        display: block;\n        font-family: -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"JetBrains Mono\", monospace;\n        color: #f1f5f9;\n        background: radial-gradient(circle at 85% 15%, #2e1065 0%, #090314 85%);\n        border: 2px solid #7c3aed;\n        border-radius: 12px;\n        overflow: hidden;\n        box-shadow: 0 8px 32px rgba(124, 58, 237, 0.35), inset 0 1px 0 rgba(163, 230, 53, 0.2);\n      }\n      .enclave-grid {\n        display: grid;\n        grid-template-columns: 110px 1fr;\n        gap: 12px;\n        padding: 14px;\n        background: rgba(0, 0, 0, 0.5);\n      }\n      .scanner-col {\n        display: flex;\n        flex-direction: column;\n        align-items: center;\n        justify-content: center;\n        position: relative;\n      }\n      .radar-scope {\n        width: 88px;\n        height: 88px;\n        border-radius: 50%;\n        border: 2px solid #a3e635;\n        position: relative;\n        overflow: hidden;\n        background: radial-gradient(circle, rgba(163, 230, 53, 0.15) 0%, rgba(0, 0, 0, 0.8) 75%);\n        box-shadow: 0 0 16px rgba(163, 230, 53, 0.3);\n      }\n      .radar-sweep {\n        position: absolute;\n        inset: 0;\n        background: conic-gradient(from 0deg, rgba(163, 230, 53, 0.45) 0deg, transparent 60deg, transparent 360deg);\n        border-radius: 50%;\n        animation: radarSpin 2.5s linear infinite;\n      }\n      @keyframes radarSpin {\n        from { transform: rotate(0deg); }\n        to { transform: rotate(360deg); }\n      }\n      .radar-target {\n        position: absolute;\n        top: 50%;\n        left: 50%;\n        transform: translate(-50%, -50%);\n      }\n      .enclave-info {\n        display: flex;\n        flex-direction: column;\n        gap: 6px;\n      }\n      .brand-title {\n        display: flex;\n        align-items: center;\n        gap: 8px;\n      }\n      .brand-title h3 {\n        margin: 0;\n        font-size: 13px;\n        font-weight: 900;\n        letter-spacing: 0.08em;\n        color: #a3e635;\n        font-family: 'JetBrains Mono', monospace;\n      }\n      .security-badge {\n        font-size: 9px;\n        font-weight: 800;\n        padding: 2px 6px;\n        border-radius: 4px;\n        background: #7c3aed33;\n        color: #c4b5fd;\n        border: 1px solid #7c3aed66;\n      }\n      .enclave-metrics {\n        display: flex;\n        gap: 6px;\n        margin-top: 2px;\n      }\n      .metric-pill {\n        flex: 1;\n        background: rgba(0, 0, 0, 0.6);\n        border: 1px solid #7c3aed44;\n        padding: 5px 8px;\n        border-radius: 6px;\n        font-size: 10px;\n      }\n      .metric-pill .lbl { color: #94a3b8; font-size: 8px; font-weight: 700; }\n      .metric-pill .val { color: #f8fafc; font-weight: 800; font-family: 'JetBrains Mono', monospace; }\n      .actions-strip {\n        display: flex;\n        gap: 6px;\n        padding: 8px 14px;\n        background: rgba(10, 5, 20, 0.85);\n        border-top: 1px solid #7c3aed33;\n      }\n      .btn-action {\n        flex: 1;\n        background: #7c3aed22;\n        border: 1px solid #7c3aed77;\n        border-radius: 6px;\n        color: #a3e635;\n        font-size: 10px;\n        font-weight: 700;\n        font-family: 'JetBrains Mono', monospace;\n        padding: 6px 8px;\n        cursor: pointer;\n        transition: all 0.15s ease;\n      }\n      .btn-action:hover {\n        background: #7c3aed55;\n        border-color: #a3e635;\n        box-shadow: 0 0 10px rgba(163, 230, 53, 0.3);\n      }\n      .terminal-deck {\n        padding: 8px 14px;\n        background: #020205;\n        border-top: 1px solid #7c3aed33;\n        font-family: 'JetBrains Mono', monospace;\n        font-size: 10px;\n        color: #a3e635;\n        max-height: 85px;\n        overflow-y: auto;\n        white-space: pre-wrap;\n      }\n    ";
    const body = ((self) => `
      <div class="enclave-grid">
        <div class="scanner-col">
          <div class="radar-scope">
            <div class="radar-sweep"></div>
            <div class="radar-target">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#a3e635" stroke-width="1.8">
                <path d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5zM9 7a3 3 0 0 1 6 0v3H9V7z"/>
                <circle cx="12" cy="16" r="1.5" fill="#a3e635"/>
              </svg>
            </div>
          </div>
          <span style="font-size: 8px; color: #a3e635; font-weight: 800; margin-top: 4px; letter-spacing: 0.05em;">RADAR ACTIVE</span>
        </div>
        <div class="enclave-info">
          <div class="brand-title">
            <h3>[WHO.DIS?]</h3>
            <span class="security-badge">FIDO2 LEVEL 3</span>
          </div>
          <p style="margin: 0; font-size: 10px; color: #cbd5e1; line-height: 1.3;">
            Hardware WebAuthn biometric enclave with multi-protocol identity verification.
          </p>
          <div class="enclave-metrics">
            <div class="metric-pill">
              <div class="lbl">PROTOCOL</div>
              <div class="val">WEBAUTHN</div>
            </div>
            <div class="metric-pill">
              <div class="lbl">PASSKEYS</div>
              <div class="val">${self.lastData?.passkey?.registered_count ?? 'READY'}</div>
            </div>
            <div class="metric-pill">
              <div class="lbl">GATE STATUS</div>
              <div class="val" style="color: #a3e635;">${self.status}</div>
            </div>
          </div>
        </div>
      </div>
      <div class="actions-strip">
        <button class="btn-action" data-action="passkey">CHALLENGE</button>
        <button class="btn-action" data-action="audit">AUDIT CREDS</button>
        <button class="btn-action" data-action="status">REFRESH</button>
      </div>
      <div class="terminal-deck">${self.output || 'Awaiting challenge verification...'}</div>
    `)(this);
    root.innerHTML = '<style>' + styles + '</style>' + body;

    
      root.querySelectorAll('.btn-action').forEach(btn => {
        btn.addEventListener('click', () => {
          const act = btn.getAttribute('data-action');
          if (act === 'passkey') this.execute('passkey', ['status']);
          else if (act === 'audit') this.execute('audit', []);
          else this.execute('status', ['--json']);
        });
      });
    
  }
}

if (!customElements.get('tr-auth-card')) {
  customElements.define('tr-auth-card', AuthCard);
}
