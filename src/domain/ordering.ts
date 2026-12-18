import { generateKeyBetween } from 'fractional-indexing';

/** Fractional index keys must be compared by code unit, not with localeCompare. */
export function compareKeys(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function compareBySortKey<T extends { sortKey: string; id: string }>(a: T, b: T): number {
  return compareKeys(a.sortKey, b.sortKey) || compareKeys(a.id, b.id);
}

/**
 * A key that sorts after `prev` and before `next` (either may be null for the ends).
 * If the neighbours are out of order or equal (possible after merging data from several
 * devices), falls back to a key right after `prev`.
 */
export function keyBetween(prev: string | null, next: string | null): string {
  if (prev !== null && next !== null && compareKeys(prev, next) >= 0) {
    return generateKeyBetween(prev, null);
  }
  return generateKeyBetween(prev, next);
}

/** A key after every key in the list. */
export function keyAfterAll(keys: readonly string[]): string {
  let max: string | null = null;
  for (const k of keys) if (max === null || compareKeys(k, max) > 0) max = k;
  return generateKeyBetween(max, null);
}
