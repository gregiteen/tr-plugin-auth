import { describe, expect, it } from 'vitest';
import { pruneCandidates, pruneSummary } from '../src/secrets-prune.mjs';

const rows = [
  { key: 'GOOD', repos: ['portfolio-site'], tracking_status: 'ok', fingerprint_full: 'a', set: true },
  { key: 'UNBOUND', repos: [], tracking_status: 'ok', fingerprint_full: 'b', set: true },
  { key: 'DEAD', repos: ['x'], tracking_status: 'error', fingerprint_full: 'c', set: true },
  { key: 'TWIN_1', repos: ['x'], tracking_status: 'ok', fingerprint_full: 'd', set: true },
  { key: 'TWIN_2', repos: ['y'], tracking_status: 'ok', fingerprint_full: 'd', set: true },
  { key: 'EXEMPT_ERR', repos: ['x'], tracking_status: 'error', tracking_exempt: true, fingerprint_full: 'e', set: true },
];

describe('prune report', () => {
  it('lists unbound, errored and duplicated keys with the reason', () => {
    const c = pruneCandidates(rows);
    const by = Object.fromEntries(c.map((x) => [x.key, x.reasons]));
    expect(by.UNBOUND).toEqual(['unbound']);
    expect(by.DEAD).toEqual(['error']);
    expect(by.TWIN_1).toEqual(['same value as TWIN_2']);
    expect(by.TWIN_2).toEqual(['same value as TWIN_1']);
  });

  it('leaves healthy, bound and exempt keys out', () => {
    const keys = pruneCandidates(rows).map((x) => x.key);
    expect(keys).not.toContain('GOOD');
    expect(keys).not.toContain('EXEMPT_ERR');
  });

  it('summarises the counts', () => {
    expect(pruneSummary(rows, pruneCandidates(rows))).toEqual({ total: 6, candidates: 4, unbound: 1, errored: 1, duplicated: 2 });
  });
});

describe('prune report on live store rows', () => {
  it('finds duplicates by the `fingerprint` field listSecretsMeta actually returns', () => {
    const live = [
      { key: 'A', repos: ['x'], tracking_status: 'ok', fingerprint: 'abc123abc123', set: true },
      { key: 'B', repos: ['y'], tracking_status: 'ok', fingerprint: 'abc123abc123', set: true },
    ];
    expect(pruneCandidates(live).map((c) => c.reasons)).toEqual([['same value as B'], ['same value as A']]);
  });
});
