import { arrayMove } from '@dnd-kit/sortable';
import type { IsoDate } from '../../domain/types';

/** Column id → ordered todo ids, as currently displayed (after filtering). */
export type Columns = Record<string, string[]>;

export const BACKLOG_COLUMN = 'backlog';
const WEEK_PREFIX = 'week:';

/** Column id of the week starting on `weekStart` (a Monday). */
export function weekColumnId(weekStart: IsoDate): string {
  return `${WEEK_PREFIX}${weekStart}`;
}

export function isColumnId(id: string): boolean {
  return id === BACKLOG_COLUMN || id.startsWith(WEEK_PREFIX);
}

/** Week start of a column, or null for the backlog. */
export function columnWeek(columnId: string): IsoDate | null {
  return columnId === BACKLOG_COLUMN ? null : columnId.slice(WEEK_PREFIX.length);
}

/** The column an id belongs to: the column itself, or the column containing that todo. */
export function findColumn(columns: Columns, id: string): string | undefined {
  if (id in columns) return id;
  return Object.keys(columns).find((key) => columns[key]?.includes(id));
}

/**
 * While dragging over another column: move the active todo into it, in front of the
 * hovered todo (or at the end when hovering the column itself).
 * Returns the same object when nothing changes.
 */
export function moveAcross(columns: Columns, activeId: string, overId: string): Columns {
  const from = findColumn(columns, activeId);
  const to = findColumn(columns, overId);
  if (!from || !to || from === to) return columns;
  const fromItems = (columns[from] ?? []).filter((id) => id !== activeId);
  const toItems = [...(columns[to] ?? [])];
  const overIndex = toItems.indexOf(overId);
  toItems.splice(overIndex >= 0 ? overIndex : toItems.length, 0, activeId);
  return { ...columns, [from]: fromItems, [to]: toItems };
}

/** On drop inside one column: move the active todo to the hovered position. */
export function reorderWithin(columns: Columns, activeId: string, overId: string): Columns {
  const column = findColumn(columns, activeId);
  if (!column || findColumn(columns, overId) !== column) return columns;
  const items = columns[column] ?? [];
  const from = items.indexOf(activeId);
  const to = overId === column ? items.length - 1 : items.indexOf(overId);
  if (from < 0 || to < 0 || from === to) return columns;
  return { ...columns, [column]: arrayMove(items, from, to) };
}

export interface Placement {
  columnId: string;
  index: number;
  prevId: string | null;
  nextId: string | null;
}

export function placementOf(columns: Columns, id: string): Placement | null {
  const columnId = findColumn(columns, id);
  if (!columnId) return null;
  const items = columns[columnId] ?? [];
  const index = items.indexOf(id);
  return {
    columnId,
    index,
    prevId: items[index - 1] ?? null,
    nextId: items[index + 1] ?? null,
  };
}

/**
 * The move to persist after a drop, or null if the todo ended where it started.
 */
export function resolveDrop(
  start: Columns,
  end: Columns,
  activeId: string,
): { week: IsoDate | null; prevId: string | null; nextId: string | null } | null {
  const before = placementOf(start, activeId);
  const after = placementOf(end, activeId);
  if (!after) return null;
  if (before && before.columnId === after.columnId && before.index === after.index) return null;
  return { week: columnWeek(after.columnId), prevId: after.prevId, nextId: after.nextId };
}
