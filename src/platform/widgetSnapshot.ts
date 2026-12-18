import { addDays, format } from 'date-fns';
import { compareInColumn } from '../domain/board';
import { compareBySortKey } from '../domain/ordering';
import type { IsoDate, Tag, Todo, TodoList } from '../domain/types';
import { parseIsoDate } from '../domain/week';

/**
 * Data for the Android home screen widget. The widget filters to "this week" itself (with
 * the device's current date), so the snapshot carries every open todo up to two weeks ahead
 * and stays correct across midnight until the app runs again.
 */
export interface WidgetSnapshot {
  version: 1;
  locale: string;
  strings: WidgetStrings;
  lists: Array<Pick<TodoList, 'id' | 'name' | 'color'>>;
  todos: Array<{
    id: string;
    listId: string;
    title: string;
    date: IsoDate;
    tagColor: string | null;
  }>;
}

export interface WidgetStrings {
  /** e.g. "KW {n}" */
  week: string;
  today: string;
  /** e.g. "seit {date}" */
  overdueSince: string;
  empty: string;
  /** e.g. "+{n} weitere" */
  more: string;
  noLists: string;
}

const LOOKAHEAD_DAYS = 14;

export function buildWidgetSnapshot(
  state: {
    todos: Record<string, Todo>;
    tags: Record<string, Tag>;
    lists: Record<string, TodoList>;
  },
  today: IsoDate,
  locale: string,
  strings: WidgetStrings,
): WidgetSnapshot {
  const horizon = format(addDays(parseIsoDate(today), LOOKAHEAD_DAYS), 'yyyy-MM-dd');
  const todos = Object.values(state.todos)
    .filter((t) => t.deletedAt === null && !t.done && t.date !== null && t.date <= horizon)
    .sort(compareInColumn(today));
  return {
    version: 1,
    locale,
    strings,
    lists: Object.values(state.lists)
      .sort(compareBySortKey)
      .map(({ id, name, color }) => ({ id, name, color })),
    todos: todos.map((t) => ({
      id: t.id,
      listId: t.listId,
      title: t.title,
      date: t.date as IsoDate,
      tagColor: t.tagIds.map((id) => state.tags[id]?.color).find(Boolean) ?? null,
    })),
  };
}

/** Parses deep links from the widget: myorganizer://new?list=… and myorganizer://todo/<id>. */
export type DeepLink =
  | { kind: 'new'; listId: string | null }
  | { kind: 'todo'; id: string }
  | { kind: 'list'; id: string };

export function parseDeepLink(url: string): DeepLink | null {
  const match = /^myorganizer:\/\/([^/?#]+)(?:\/([^?#]*))?(?:\?([^#]*))?/.exec(url);
  if (!match) return null;
  const [, host, path, query] = match;
  if (host === 'new') {
    return { kind: 'new', listId: new URLSearchParams(query ?? '').get('list') };
  }
  if (host === 'todo' && path) return { kind: 'todo', id: decodeURIComponent(path) };
  if (host === 'list' && path) return { kind: 'list', id: decodeURIComponent(path) };
  return null;
}
