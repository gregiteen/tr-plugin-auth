import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.HTMLElement = class {
  attachShadow() {
    return { innerHTML: '', querySelectorAll: () => [], getElementById: () => null };
  }
};
globalThis.customElements = { get: () => undefined, define: () => {} };
globalThis.window = { addEventListener: () => {}, removeEventListener: () => {} };

const { asObject, escapeHtml, AuthCard } = await import('../ui/card.js');

test('asObject parses valid JSON object or string and rejects malformed values', () => {
  assert.deepEqual(asObject('{"valid": true}'), { valid: true });
  assert.deepEqual(asObject({ output: '{"nested": 123}' }), { nested: 123 });
  assert.deepEqual(asObject({ direct: 'object' }), { direct: 'object' });
  assert.equal(asObject('not-json'), null);
  assert.equal(asObject(null), null);
  assert.equal(asObject(undefined), null);
});

test('escapeHtml properly sanitizes special characters', () => {
  assert.equal(escapeHtml('<script>alert("xss")&\'</script>'), '&lt;script&gt;alert(&quot;xss&quot;)&amp;&#39;&lt;/script&gt;');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
});

test('AuthCard declares exactly four task-focused screens', () => {
  const card = new AuthCard();
  const screens = card.screens;
  assert.equal(screens.length, 4);
  assert.deepEqual(
    screens.map((s) => s.id),
    ['passkeys', 'google', 'secrets', 'audit']
  );
});

test('AuthCard computes accurate verdicts across operational states', () => {
  const card = new AuthCard();

  // State: initial unread state
  assert.equal(card.computeVerdict().tone, 'muted');
  assert.equal(card.computeVerdict().label, 'Unchecked');

  // State: read error
  card.lastError = 'Host command failed';
  assert.equal(card.computeVerdict().tone, 'danger');
  assert.equal(card.computeVerdict().label, 'Read Error');
  card.lastError = null;

  // State: audit findings detected
  card.statusData = { system: { status: 'ok' } };
  card.auditData = { passed: false, findings_count: 2 };
  assert.equal(card.computeVerdict().tone, 'danger');
  assert.equal(card.computeVerdict().label, 'Policy Flagged');

  // State: overdue secrets rotation
  card.auditData = { passed: true, findings_count: 0 };
  card.secretsData = { keys: [{ key: 'OLD_KEY', rotation_overdue: true }] };
  assert.equal(card.computeVerdict().tone, 'warn');
  assert.equal(card.computeVerdict().label, 'Rotation Due');

  // State: all systems healthy and sealed
  card.secretsData = { keys: [{ key: 'FRESH_KEY', rotation_overdue: false }] };
  assert.equal(card.computeVerdict().tone, 'ok');
  assert.equal(card.computeVerdict().label, 'Enclave Secure');
});
