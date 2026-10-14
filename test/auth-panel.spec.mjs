import { afterEach, it, expect, vi } from 'vitest';
afterEach(() => vi.unstubAllGlobals());
it('registers through the authenticator and server verification before displaying success', async () => {
  vi.stubGlobal('HTMLElement', class {});
  vi.stubGlobal('customElements', { get: () => true });
  const { AuthPanel } = await import('../ui/panel.js');
  const panel = new AuthPanel(); panel.render = vi.fn(); panel.load = vi.fn();
  const create = vi.fn(async () => ({ toJSON: () => ({ id: 'fixture' }) }));
  vi.stubGlobal('PublicKeyCredential', { parseCreationOptionsFromJSON: options => options });
  vi.stubGlobal('navigator', { credentials: { create } });
  const fetch = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ challenge: 'fixture' }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ verified: true }) });
  vi.stubGlobal('fetch', fetch);
  await panel.registerPasskey();
  expect(create).toHaveBeenCalledOnce();
  expect(fetch.mock.calls[1][0]).toBe('/api/webauthn/register/verify');
  expect(panel.info).toBe('Passkey registered and verified.');
  expect(panel.load).toHaveBeenCalledOnce();
  fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ challenge: 'fixture' }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ verified: false }) });
  panel.info = ''; await panel.registerPasskey();
  expect(panel.info).not.toContain('registered and verified');
  expect(panel.error).toContain('verification failed');
});
