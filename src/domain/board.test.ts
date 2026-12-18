import { describe, expect, it } from 'vitest';
import { buildBoard, keyForDate } from './board';
import { compareKeys } from './ordering';
import { makeTodo } from './testUtils';

const today = '2026-12-18'; // Friday, week starting 2026-12-14
const THIS_WEEK = '2026-12-14';
const NEXT_WEEK = '2026-12-21';

describe('buildBoard', () => {
  it('groups by week (with rollover) and sorts by sort key', () => {
    const late = makeTodo({ date: '2026-12-15', done: true, sortKey: 'a2' });
    const early = makeTodo({ date: today, sortKey: 'a1' });
    const future = makeTodo({ date: '2026-12-24' });
    const backlog = makeTodo({ date: null });

    const board = buildBoard([late, early, future, backlog], today);
    expect(board.byWeek.get(THIS_WEEK)?.map((t) => t.id)).toEqual([early.id, late.id]);
    expect(board.byWeek.get(NEXT_WEEK)?.map((t) => t.id)).toEqual([future.id]);
    expect(board.backlog.map((t) => t.id)).toEqual([backlog.id]);
  });

  it('pins overdue todos to the top of the current week, oldest first', () => {
    const normal = makeTodo({ date: today, sortKey: 'a0' });
    const older = makeTodo({ date: '2026-12-01', sortKey: 'a9' });
    const old = makeTodo({ date: '2026-12-10', sortKey: 'a5' });
    const board = buildBoard([normal, old, older], today);
    expect(board.byWeek.get(THIS_WEEK)?.map((t) => t.id)).toEqual([older.id, old.id, normal.id]);
    expect(board.byWeek.has('2026-11-30')).toBe(false);
  });

  it('moves done todos below the open ones, keeping their order', () => {
    const doneEarly = makeTodo({ date: '2026-12-15', done: true, sortKey: 'a0' });
    const open1 = makeTodo({ date: '2026-12-16', sortKey: 'a1' });
    const doneLate = makeTodo({ date: '2026-12-17', done: true, sortKey: 'a2' });
    const open2 = makeTodo({ date: '2026-12-19', sortKey: 'a3' });
    const overdue = makeTodo({ date: '2026-12-10', sortKey: 'a4' });
    const ids = (todos: ReturnType<typeof makeTodo>[]) =>
      buildBoard(todos, today)
        .byWeek.get(THIS_WEEK)
        ?.map((t) => t.id);
    expect(ids([open2, doneLate, open1, doneEarly, overdue])).toEqual([
      overdue.id,
      open1.id,
      open2.id,
      doneEarly.id,
      doneLate.id,
    ]);
    // Unticked again: back at its old place.
    expect(ids([open2, { ...doneLate, done: false }, open1])).toEqual([
      open1.id,
      doneLate.id,
      open2.id,
    ]);
    // Also in the backlog.
    const b1 = makeTodo({ date: null, done: true, sortKey: 'a0' });
    const b2 = makeTodo({ date: null, sortKey: 'a1' });
    expect(buildBoard([b1, b2], today).backlog.map((t) => t.id)).toEqual([b2.id, b1.id]);
  });

  it('shows only the selected list', () => {
    const a = makeTodo({ listId: 'list-a' });
    const b = makeTodo({ listId: 'list-b' });
    expect(buildBoard([a, b], today, { listId: 'list-b' }).backlog.map((t) => t.id)).toEqual([
      b.id,
    ]);
  });

  it('skips deleted todos', () => {
    const board = buildBoard([makeTodo({ deletedAt: '2026-12-17T00:00:00.000Z' })], today);
    expect(board.backlog).toHaveLength(0);
  });

  it('filters by tag (any of the selected tags)', () => {
    const work = makeTodo({ tagIds: ['arbeit'] });
    const priv = makeTodo({ tagIds: ['privat'] });
    const none = makeTodo();
    const board = buildBoard([work, priv, none], today, { tagIds: ['arbeit'] });
    expect(board.backlog.map((t) => t.id)).toEqual([work.id]);
  });
});

describe('keyForDate', () => {
  const mon = makeTodo({ date: '2026-12-21', sortKey: 'a0' });
  const wed = makeTodo({ date: '2026-12-23', sortKey: 'a1' });
  const fri = makeTodo({ date: '2026-12-25', sortKey: 'a2' });
  const todos = [mon, wed, fri];

  it('inserts between earlier and later dates', () => {
    const key = keyForDate(todos, today, 'list-a', '2026-12-24');
    expect(compareKeys(key, wed.sortKey)).toBeGreaterThan(0);
    expect(compareKeys(key, fri.sortKey)).toBeLessThan(0);
  });

  it('puts same-day todos after the existing ones of that day', () => {
    const key = keyForDate(todos, today, 'list-a', '2026-12-23');
    expect(compareKeys(key, wed.sortKey)).toBeGreaterThan(0);
    expect(compareKeys(key, fri.sortKey)).toBeLessThan(0);
  });

  it('ignores done todos at the bottom', () => {
    const done = makeTodo({ date: '2026-12-22', done: true, sortKey: 'a9' });
    const key = keyForDate([mon, wed, fri, done], today, 'list-a', '2026-12-26');
    expect(compareKeys(key, fri.sortKey)).toBeGreaterThan(0);
    expect(compareKeys(key, done.sortKey)).toBeLessThan(0);
  });

  it('goes first or last at the edges', () => {
    expect(
      compareKeys(keyForDate(todos, today, 'list-a', '2026-12-21'), mon.sortKey),
    ).toBeGreaterThan(0);
    expect(
      compareKeys(keyForDate(todos, today, 'list-a', '2026-12-27'), fri.sortKey),
    ).toBeGreaterThan(0);
    const sunday = makeTodo({ date: '2026-12-27', sortKey: 'a3' });
    const first = keyForDate([sunday], today, 'list-a', '2026-12-22');
    expect(compareKeys(first, sunday.sortKey)).toBeLessThan(0);
  });
});
