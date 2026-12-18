import type { IsoDate, Todo } from './types';

/**
 * The day a todo is displayed on. Open todos from past days roll over to today.
 * This is computed at render time and never written back, so the original date is kept
 * and rollover causes no writes (and no sync conflicts).
 */
export function effectiveDate(todo: Todo, today: IsoDate): IsoDate | null {
  if (todo.date === null) return null;
  if (!todo.done && todo.date < today) return today;
  return todo.date;
}

/** True if the todo is open and its planned day is before today. */
export function isOverdue(todo: Todo, today: IsoDate): boolean {
  return !todo.done && todo.date !== null && todo.date < today;
}
