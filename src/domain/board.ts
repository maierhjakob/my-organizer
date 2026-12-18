import { compareBySortKey, keyAfterAll, keyBetween } from './ordering';
import { effectiveDate, isOverdue } from './rollover';
import type { IsoDate, Todo } from './types';
import { weekStartOf } from './week';

export interface Board {
  backlog: Todo[];
  /** Todos per week (key: Monday of the week), sorted. Weeks without todos are absent. */
  byWeek: Map<IsoDate, Todo[]>;
}

/** The week column a todo is shown in (null = backlog). Uses the rolled-over date. */
export function weekOfTodo(todo: Todo, today: IsoDate): IsoDate | null {
  const day = effectiveDate(todo, today);
  return day === null ? null : weekStartOf(day);
}

/**
 * Display order inside a column: overdue todos first (by their original date), then the
 * open ones by sort key, done todos last (also by sort key). Sort keys are created in date
 * order, so this is "by date" until the user reorders by dragging. Unticking a todo puts it
 * back at its old place, because its sort key never changes.
 */
export function compareInColumn(today: IsoDate) {
  return (a: Todo, b: Todo): number => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    const overdueA = isOverdue(a, today);
    const overdueB = isOverdue(b, today);
    if (overdueA && overdueB) {
      return (a.date ?? '').localeCompare(b.date ?? '') || compareBySortKey(a, b);
    }
    if (overdueA !== overdueB) return overdueA ? -1 : 1;
    return compareBySortKey(a, b);
  };
}

export interface BoardFilter {
  /** Only todos of this list. */
  listId?: string;
  /** Only todos carrying at least one of these tags (empty = all). */
  tagIds?: readonly string[];
}

/** Groups todos into the backlog and week columns and sorts each column. */
export function buildBoard(todos: Iterable<Todo>, today: IsoDate, filter: BoardFilter = {}): Board {
  const filterTagIds = filter.tagIds ?? [];
  const backlog: Todo[] = [];
  const byWeek = new Map<IsoDate, Todo[]>();
  for (const todo of todos) {
    if (todo.deletedAt !== null) continue;
    if (filter.listId !== undefined && todo.listId !== filter.listId) continue;
    if (filterTagIds.length > 0 && !todo.tagIds.some((id) => filterTagIds.includes(id))) continue;
    const week = weekOfTodo(todo, today);
    if (week === null) {
      backlog.push(todo);
    } else {
      const column = byWeek.get(week);
      if (column) column.push(todo);
      else byWeek.set(week, [todo]);
    }
  }
  const compare = compareInColumn(today);
  backlog.sort(compare);
  for (const column of byWeek.values()) column.sort(compare);
  return { backlog, byWeek };
}

/** The todos of one list in one column (week start, or null = backlog), sorted. */
export function columnTodos(
  todos: Iterable<Todo>,
  today: IsoDate,
  listId: string,
  week: IsoDate | null,
): Todo[] {
  const board = buildBoard(todos, today, { listId });
  return week === null ? board.backlog : (board.byWeek.get(week) ?? []);
}

/**
 * Sort key that places a todo with `date` by date inside its column: before the first
 * (non-overdue) todo with a later date, otherwise at the end. Backlog: at the end.
 * Overdue todos are pinned to the top and done todos sit at the bottom anyway, so both
 * are ignored here.
 */
export function keyForDate(
  todos: Iterable<Todo>,
  today: IsoDate,
  listId: string,
  date: IsoDate | null,
  excludeId?: string,
): string {
  const probe = { date, done: false } as Todo;
  const displayDay = date === null ? null : (effectiveDate(probe, today) as IsoDate);
  const week = displayDay === null ? null : weekStartOf(displayDay);
  const column = columnTodos(todos, today, listId, week).filter(
    (t) => t.id !== excludeId && !t.done && !isOverdue(t, today),
  );
  if (date === null) return keyAfterAll(column.map((t) => t.sortKey));
  const nextIndex = column.findIndex((t) => t.date !== null && t.date > date);
  if (nextIndex < 0) return keyAfterAll(column.map((t) => t.sortKey));
  const prev = column[nextIndex - 1];
  const next = column[nextIndex];
  return keyBetween(prev?.sortKey ?? null, next?.sortKey ?? null);
}
