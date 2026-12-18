import { describe, expect, it } from 'vitest';
import { compareKeys, keyAfterAll, keyBetween } from './ordering';

describe('ordering keys', () => {
  it('creates keys between neighbours', () => {
    const a = keyBetween(null, null);
    const c = keyBetween(a, null);
    const b = keyBetween(a, c);
    expect([c, a, b].sort(compareKeys)).toEqual([a, b, c]);
  });

  it('survives many inserts at the same spot', () => {
    let low = keyBetween(null, null);
    const high = keyBetween(low, null);
    for (let i = 0; i < 200; i++) {
      const mid = keyBetween(low, high);
      expect(compareKeys(low, mid)).toBeLessThan(0);
      expect(compareKeys(mid, high)).toBeLessThan(0);
      low = mid;
    }
  });

  it('does not throw on equal or swapped neighbours', () => {
    const a = keyBetween(null, null);
    expect(compareKeys(keyBetween(a, a), a)).toBeGreaterThan(0);
    const b = keyBetween(a, null);
    expect(compareKeys(keyBetween(b, a), b)).toBeGreaterThan(0);
  });

  it('appends after all keys', () => {
    const keys = ['a0', 'a5', 'a2'];
    const k = keyAfterAll(keys);
    for (const existing of keys) expect(compareKeys(k, existing)).toBeGreaterThan(0);
    expect(keyAfterAll([])).toBeTypeOf('string');
  });
});
