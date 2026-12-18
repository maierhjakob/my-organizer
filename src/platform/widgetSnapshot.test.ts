import { describe, expect, it } from 'vitest';
import { makeTodo } from '../domain/testUtils';
import type { Tag, TodoList } from '../domain/types';
import { buildWidgetSnapshot, parseDeepLink, type WidgetStrings } from './widgetSnapshot';

const strings: WidgetStrings = {
  week: 'KW {n}',
  today: 'Heute',
  overdueSince: 'seit {date}',
  empty: 'Alles erledigt',
  more: '+{n} weitere',
  noLists: 'Keine Listen',
};
const named = (id: string, sortKey: string, color: string) => ({
  id,
  name: id,
  color,
  sortKey,
  updatedAt: 'x',
  deletedAt: null,
});

describe('buildWidgetSnapshot', () => {
  it('contains open, dated todos up to two weeks ahead, overdue first', () => {
    const today = '2026-12-18';
    const todos = [
      makeTodo({ id: 'later', date: '2026-12-20', sortKey: 'a1' }),
      makeTodo({ id: 'overdue', date: '2026-12-10', sortKey: 'a9' }),
      makeTodo({ id: 'first', date: '2026-12-18', sortKey: 'a0', tagIds: ['t1'] }),
      makeTodo({ id: 'done', date: '2026-12-18', done: true }),
      makeTodo({ id: 'backlog', date: null }),
      makeTodo({ id: 'far', date: '2027-01-10' }),
      makeTodo({ id: 'deleted', date: '2026-12-18', deletedAt: 'x' }),
    ];
    const snapshot = buildWidgetSnapshot(
      {
        todos: Object.fromEntries(todos.map((t) => [t.id, t])),
        tags: { t1: named('t1', 'a0', '#b7832f') as Tag },
        lists: {
          b: named('b', 'a1', '#46614b') as TodoList,
          a: named('a', 'a0', '#3d5a99') as TodoList,
        },
      },
      today,
      'de',
      strings,
    );
    expect(snapshot.todos.map((t) => t.id)).toEqual(['overdue', 'first', 'later']);
    expect(snapshot.todos[1]?.tagColor).toBe('#b7832f');
    expect(snapshot.lists.map((l) => l.id)).toEqual(['a', 'b']);
  });
});

describe('parseDeepLink', () => {
  it('parses widget links', () => {
    expect(parseDeepLink('myorganizer://new?list=list-arbeit')).toEqual({
      kind: 'new',
      listId: 'list-arbeit',
    });
    expect(parseDeepLink('myorganizer://new')).toEqual({ kind: 'new', listId: null });
    expect(parseDeepLink('myorganizer://todo/abc-123')).toEqual({ kind: 'todo', id: 'abc-123' });
    expect(parseDeepLink('myorganizer://list/list-privat')).toEqual({
      kind: 'list',
      id: 'list-privat',
    });
    expect(parseDeepLink('https://example.com')).toBeNull();
    expect(parseDeepLink('myorganizer://todo/')).toBeNull();
  });
});
