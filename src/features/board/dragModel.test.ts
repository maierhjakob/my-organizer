import { describe, expect, it } from 'vitest';
import {
  BACKLOG_COLUMN,
  type Columns,
  columnWeek,
  findColumn,
  isColumnId,
  moveAcross,
  reorderWithin,
  resolveDrop,
  weekColumnId,
} from './dragModel';

const W52 = weekColumnId('2026-12-21');
const W53 = weekColumnId('2026-12-28');

const start: Columns = {
  [BACKLOG_COLUMN]: ['b1'],
  [W52]: ['a', 'b', 'c'],
  [W53]: [],
};

describe('column ids', () => {
  it('maps between days and column ids', () => {
    expect(columnWeek(W52)).toBe('2026-12-21');
    expect(columnWeek(BACKLOG_COLUMN)).toBeNull();
    expect(isColumnId(W52)).toBe(true);
    expect(isColumnId('a')).toBe(false);
    expect(findColumn(start, 'b')).toBe(W52);
    expect(findColumn(start, W53)).toBe(W53);
  });
});

describe('moveAcross', () => {
  it('inserts before the hovered todo', () => {
    const cols = moveAcross(start, 'b1', 'b');
    expect(cols[W52]).toEqual(['a', 'b1', 'b', 'c']);
    expect(cols[BACKLOG_COLUMN]).toEqual([]);
  });

  it('appends when hovering an (empty) column', () => {
    expect(moveAcross(start, 'a', W53)[W53]).toEqual(['a']);
  });

  it('returns the same object within one column', () => {
    expect(moveAcross(start, 'a', 'c')).toBe(start);
  });
});

describe('reorderWithin', () => {
  it('moves to the hovered index', () => {
    expect(reorderWithin(start, 'a', 'c')[W52]).toEqual(['b', 'c', 'a']);
    expect(reorderWithin(start, 'c', 'a')[W52]).toEqual(['c', 'a', 'b']);
  });

  it('moves to the end when hovering the column', () => {
    expect(reorderWithin(start, 'a', W52)[W52]).toEqual(['b', 'c', 'a']);
  });
});

describe('resolveDrop', () => {
  it('is null when nothing changed', () => {
    expect(resolveDrop(start, start, 'b')).toBeNull();
  });

  it('gives neighbours for a reorder', () => {
    const end = reorderWithin(start, 'c', 'a');
    expect(resolveDrop(start, end, 'c')).toEqual({
      week: '2026-12-21',
      prevId: null,
      nextId: 'a',
    });
  });

  it('gives the target week for a move to another column', () => {
    const end = moveAcross(start, 'b', W53);
    expect(resolveDrop(start, end, 'b')).toEqual({
      week: '2026-12-28',
      prevId: null,
      nextId: null,
    });
    const toBacklog = moveAcross(start, 'a', BACKLOG_COLUMN);
    expect(resolveDrop(start, toBacklog, 'a')).toEqual({ week: null, prevId: 'b1', nextId: null });
  });
});
