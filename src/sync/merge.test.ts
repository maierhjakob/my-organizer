import { describe, expect, it } from 'vitest';
import { makeTodo } from '../domain/testUtils';
import { diffRemote, newerOf, withoutOldTombstones } from './merge';
import { parseSyncFile, serializeSyncFile } from './syncFormat';

const T1 = '2026-12-18T10:00:00.000Z';
const T2 = '2026-12-18T11:00:00.000Z';
const empty = { tags: [], lists: [], templates: [], shares: [] };

describe('newerOf', () => {
  it('picks the later change', () => {
    const a = makeTodo({ id: 'x', title: 'alt', updatedAt: T1 });
    const b = makeTodo({ id: 'x', title: 'neu', updatedAt: T2 });
    expect(newerOf(a, b)).toBe(b);
    expect(newerOf(b, a)).toBe(b);
  });

  it('prefers the deletion on a tie and is symmetric otherwise', () => {
    const a = makeTodo({ id: 'x', updatedAt: T1 });
    const del = makeTodo({ id: 'x', updatedAt: T1, deletedAt: T1 });
    expect(newerOf(a, del)).toBe(del);
    expect(newerOf(del, a)).toBe(del);
    const c = makeTodo({ id: 'x', title: 'c', updatedAt: T1 });
    const d = makeTodo({ id: 'x', title: 'd', updatedAt: T1 });
    expect(newerOf(c, d)).toBe(newerOf(d, c));
  });
});

describe('diffRemote', () => {
  it('returns only new or newer remote records', () => {
    const same = makeTodo({ id: 'same', updatedAt: T1 });
    const localNewer = makeTodo({ id: 'ln', title: 'lokal', updatedAt: T2 });
    const remoteNewer = makeTodo({ id: 'rn', title: 'remote', updatedAt: T2 });
    const added = makeTodo({ id: 'added', updatedAt: T1 });
    const diff = diffRemote(
      {
        todos: [same, localNewer, makeTodo({ id: 'rn', title: 'alt', updatedAt: T1 })],
        ...empty,
      },
      {
        todos: [
          { ...same },
          makeTodo({ id: 'ln', title: 'alt', updatedAt: T1 }),
          remoteNewer,
          added,
        ],
        ...empty,
      },
    );
    expect(diff.todos.map((t) => t.id).sort()).toEqual(['added', 'rn']);
  });

  it('propagates deletions', () => {
    const live = makeTodo({ id: 'x', updatedAt: T1 });
    const deleted = { ...live, updatedAt: T2, deletedAt: T2 };
    expect(diffRemote({ todos: [live], ...empty }, { todos: [deleted], ...empty }).todos).toEqual([
      deleted,
    ]);
  });
});

describe('withoutOldTombstones', () => {
  it('drops only old tombstones', () => {
    const now = new Date('2026-12-18T00:00:00.000Z');
    const state = {
      todos: [
        makeTodo({ id: 'live' }),
        makeTodo({ id: 'recent', deletedAt: '2026-12-01T00:00:00.000Z' }),
        makeTodo({ id: 'old', deletedAt: '2026-09-01T00:00:00.000Z' }),
      ],
      ...empty,
    };
    expect(withoutOldTombstones(state, now).todos.map((t) => t.id)).toEqual(['live', 'recent']);
  });
});

describe('sync file', () => {
  it('round-trips and skips invalid records', () => {
    const todo = makeTodo({ id: 'ok' });
    const text = serializeSyncFile({
      deviceId: 'd1',
      deviceName: 'Test',
      writtenAt: T1,
      todos: [todo],
      tags: [],
      lists: [],
      templates: [],
      shares: [],
    });
    const withBroken = JSON.parse(text);
    withBroken.todos.push({ id: 'broken' });
    const parsed = parseSyncFile(JSON.stringify(withBroken));
    expect(parsed?.todos).toEqual([todo]);
    expect(parseSyncFile('not json')).toBeNull();
    expect(parseSyncFile(JSON.stringify({ ...withBroken, version: 99 }))).toBeNull();
    expect(parseSyncFile(JSON.stringify({ format: 'other' }))).toBeNull();
  });

  it('syncs templates and reads files without them (older app versions)', () => {
    const template = {
      id: 'tpl',
      name: 'Einkauf',
      items: ['Milch'],
      sortKey: 'a0',
      updatedAt: T1,
      deletedAt: null,
    };
    const text = serializeSyncFile({
      deviceId: 'd1',
      deviceName: 'Test',
      writtenAt: T1,
      todos: [],
      tags: [],
      lists: [],
      templates: [template],
      shares: [],
    });
    expect(parseSyncFile(text)?.templates).toEqual([template]);
    const { templates: _, ...old } = JSON.parse(text);
    expect(parseSyncFile(JSON.stringify(old))?.templates).toEqual([]);
    const renamed = { ...template, name: 'Einkaufsliste', updatedAt: T2 };
    expect(
      diffRemote(
        { todos: [], ...empty, templates: [template] },
        { todos: [], ...empty, templates: [renamed] },
      ).templates,
    ).toEqual([renamed]);
  });

  it('reads todos from devices without checklists as having an empty one', () => {
    const { checklist: _, ...oldTodo } = makeTodo({ id: 'old' });
    const text = serializeSyncFile({
      deviceId: 'd1',
      deviceName: 'Old phone',
      writtenAt: T1,
      todos: [oldTodo as never],
      tags: [],
      lists: [],
      templates: [],
      shares: [],
    });
    expect(parseSyncFile(text)?.todos[0]?.checklist).toEqual([]);
  });
});
