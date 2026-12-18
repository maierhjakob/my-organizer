import { v7 as uuidv7 } from 'uuid';
import { createStore } from 'zustand/vanilla';
import type { OrganizerRepository } from '../data/repository';
import { columnTodos, keyForDate } from '../domain/board';
import { LEGACY_COLOR_MAP } from '../domain/colors';
import { compareBySortKey, keyAfterAll, keyBetween } from '../domain/ordering';
import { effectiveDate, isOverdue } from '../domain/rollover';
import type { ChecklistItem, IsoDate, Tag, Todo, TodoList } from '../domain/types';
import { sameWeekdayIn, todayIso, weekStartOf } from '../domain/week';
import { newerOf } from '../sync/merge';
import type { SyncState } from '../sync/syncFormat';

/**
 * Default lists use fixed ids so that every device seeds the same records and they
 * merge cleanly once sync exists (instead of producing duplicates).
 */
export const DEFAULT_LISTS: ReadonlyArray<Pick<TodoList, 'id' | 'name' | 'color'>> = [
  { id: 'list-arbeit', name: 'Arbeit', color: '#3d5a99' },
  { id: 'list-privat', name: 'Privat', color: '#46614b' },
];

/** Before lists existed, Arbeit/Privat were tags with these ids. */
const LEGACY_TAG_TO_LIST: Readonly<Record<string, string>> = {
  'tag-arbeit': 'list-arbeit',
  'tag-privat': 'list-privat',
};
const FALLBACK_LIST_ID = 'list-privat';

/**
 * Seeded default lists carry this fixed timestamp, so they are identical on every device
 * and any real change (rename, recolour, delete) on any device wins when syncing.
 */
export const SEED_TIMESTAMP = '1970-01-01T00:00:00.000Z';

/** Trims item texts and drops empty items. */
function cleanChecklist(items: ChecklistItem[]): ChecklistItem[] {
  return items.map((item) => ({ ...item, text: item.text.trim() })).filter((item) => item.text);
}

export interface NewTodoInput {
  listId: string;
  title: string;
  date?: IsoDate | null;
  notes?: string;
  tagIds?: string[];
  checklist?: ChecklistItem[];
}

export type TodoPatch = Partial<
  Pick<Todo, 'title' | 'notes' | 'date' | 'done' | 'tagIds' | 'listId' | 'checklist'>
>;

export type NamedPatch = Partial<Pick<Tag, 'name' | 'color'>>;

export interface MoveTarget {
  /** Target column: a week (its Monday), or null for the backlog. */
  week: IsoDate | null;
  /** Id of the todo that will be directly above the moved one, if any. */
  prevId?: string | null;
  /** Id of the todo that will be directly below the moved one, if any. */
  nextId?: string | null;
}

export interface OrganizerState {
  /** Live (not deleted) records by id. */
  todos: Record<string, Todo>;
  tags: Record<string, Tag>;
  lists: Record<string, TodoList>;
  loaded: boolean;
  error: string | null;

  load(): Promise<void>;
  addTodo(input: NewTodoInput): Promise<Todo>;
  updateTodo(id: string, patch: TodoPatch): Promise<void>;
  toggleDone(id: string): Promise<void>;
  /** Ticks or unticks one checklist item of a todo. */
  toggleChecklistItem(todoId: string, itemId: string): Promise<void>;
  deleteTodo(id: string): Promise<void>;
  moveTodo(id: string, target: MoveTarget): Promise<void>;
  addTag(name: string, color: string): Promise<Tag>;
  updateTag(id: string, patch: NamedPatch): Promise<void>;
  deleteTag(id: string): Promise<void>;
  addList(name: string, color: string): Promise<TodoList>;
  updateList(id: string, patch: NamedPatch): Promise<void>;
  /** Deletes the list and all its todos. The last remaining list cannot be deleted. */
  deleteList(id: string): Promise<void>;
  /**
   * Applies records from another device as they are (timestamps untouched). A record is
   * skipped if the local one changed in the meantime and is newer. Returns how many applied.
   */
  applyRemote(changes: SyncState): Promise<number>;
}

export interface StoreDeps {
  now: () => Date;
  newId: () => string;
}

const defaultDeps: StoreDeps = { now: () => new Date(), newId: () => uuidv7() };

/** Lists sorted for display. */
export function sortedLists(lists: Record<string, TodoList>): TodoList[] {
  return Object.values(lists).sort(compareBySortKey);
}

export function createOrganizerStore(repo: OrganizerRepository, deps: StoreDeps = defaultDeps) {
  const stamp = () => deps.now().toISOString();
  const today = () => todayIso(deps.now());

  return createStore<OrganizerState>()((set, get) => {
    /** Optimistic update in memory, then persist. Deleted records leave the state. */
    async function save<K extends 'todos' | 'tags' | 'lists'>(
      key: K,
      record: OrganizerState[K][string],
      persist: () => Promise<void>,
    ) {
      set((s) => {
        const map = { ...s[key] } as Record<string, typeof record>;
        if (record.deletedAt === null) map[record.id] = record;
        else delete map[record.id];
        return { [key]: map } as Partial<OrganizerState>;
      });
      try {
        await persist();
      } catch (e) {
        set({ error: String(e) });
        throw e;
      }
    }
    const saveTodo = (todo: Todo) => save('todos', todo, () => repo.upsertTodo(todo));
    const saveTag = (tag: Tag) => save('tags', tag, () => repo.upsertTag(tag));
    const saveList = (list: TodoList) => save('lists', list, () => repo.upsertList(list));

    function requireTodo(id: string): Todo {
      const todo = get().todos[id];
      if (!todo) throw new Error(`Unknown todo ${id}`);
      return todo;
    }

    function requireList(id: string): TodoList {
      const list = get().lists[id];
      if (!list) throw new Error(`Unknown list ${id}`);
      return list;
    }

    /** Sort key that places a todo by date in its column. */
    function keyByDate(listId: string, date: IsoDate | null, excludeId?: string): string {
      return keyForDate(Object.values(get().todos), today(), listId, date, excludeId);
    }

    /**
     * The date a todo gets when dropped into `week`:
     * - same week: unchanged (an overdue todo becomes "today", it was handled),
     * - another week: same weekday in that week,
     * - from the backlog: today for the current week, otherwise that week's Monday.
     */
    function dateForDrop(todo: Todo, week: IsoDate): IsoDate {
      const t = today();
      const shown = effectiveDate(todo, t);
      if (shown !== null && weekStartOf(shown) === week) {
        return isOverdue(todo, t) ? t : (todo.date as IsoDate);
      }
      if (shown !== null) return sameWeekdayIn(shown, week);
      return week === weekStartOf(t) ? t : week;
    }

    /**
     * First start with lists: seed the default lists and move todos from the old
     * Arbeit/Privat tags into the matching list. Deterministic, so it gives the same
     * result on every device.
     */
    async function seedListsAndMigrate(knownTags: Tag[]) {
      let prevKey: string | null = null;
      for (const def of DEFAULT_LISTS) {
        const sortKey = keyBetween(prevKey, null);
        prevKey = sortKey;
        await saveList({ ...def, sortKey, updatedAt: SEED_TIMESTAMP, deletedAt: null });
      }
      for (const todo of Object.values(get().todos)) {
        if (todo.listId) continue;
        const legacy = todo.tagIds.find((id) => id in LEGACY_TAG_TO_LIST);
        await saveTodo({
          ...todo,
          listId: legacy ? (LEGACY_TAG_TO_LIST[legacy] as string) : FALLBACK_LIST_ID,
          tagIds: todo.tagIds.filter((id) => !(id in LEGACY_TAG_TO_LIST)),
          updatedAt: stamp(),
        });
      }
      for (const tag of knownTags) {
        if (tag.id in LEGACY_TAG_TO_LIST && tag.deletedAt === null) {
          await saveTag({ ...tag, updatedAt: stamp(), deletedAt: stamp() });
        }
      }
    }

    async function addNamed<T extends Tag | TodoList>(
      existing: Record<string, T>,
      name: string,
      color: string,
      persist: (item: T) => Promise<void>,
    ): Promise<T> {
      const trimmed = name.trim();
      if (!trimmed) throw new Error('Name must not be empty');
      const item = {
        id: deps.newId(),
        name: trimmed,
        color,
        sortKey: keyAfterAll(Object.values(existing).map((t) => t.sortKey)),
        updatedAt: stamp(),
        deletedAt: null,
      } as T;
      await persist(item);
      return item;
    }

    function cleanNamedPatch(patch: NamedPatch): NamedPatch {
      if (patch.name === undefined) return patch;
      const name = patch.name.trim();
      if (!name) throw new Error('Name must not be empty');
      return { ...patch, name };
    }

    return {
      todos: {},
      tags: {},
      lists: {},
      loaded: false,
      error: null,

      async load() {
        const data = await repo.loadAll();
        const live = <T extends { id: string; deletedAt: string | null }>(items: T[]) =>
          Object.fromEntries(items.filter((i) => i.deletedAt === null).map((i) => [i.id, i]));
        set({
          todos: live(data.todos),
          tags: live(data.tags),
          lists: live(data.lists),
          loaded: true,
          error: null,
        });
        // A tombstone counts as "known", so deleted default lists are not resurrected.
        if (data.lists.length === 0) await seedListsAndMigrate(data.tags);
        // Colours from the first design → the current palette (idempotent).
        for (const tag of Object.values(get().tags)) {
          const color = LEGACY_COLOR_MAP[tag.color];
          if (color) await saveTag({ ...tag, color, updatedAt: stamp() });
        }
        for (const list of Object.values(get().lists)) {
          const color = LEGACY_COLOR_MAP[list.color];
          if (color) await saveList({ ...list, color, updatedAt: stamp() });
        }
      },

      async addTodo(input) {
        const title = input.title.trim();
        if (!title) throw new Error('Title must not be empty');
        requireList(input.listId);
        const date = input.date ?? null;
        const now = stamp();
        const todo: Todo = {
          id: deps.newId(),
          listId: input.listId,
          title,
          notes: input.notes ?? '',
          date,
          sortKey: keyByDate(input.listId, date),
          done: false,
          tagIds: input.tagIds ?? [],
          checklist: cleanChecklist(input.checklist ?? []),
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        };
        await saveTodo(todo);
        return todo;
      },

      async updateTodo(id, patch) {
        const todo = requireTodo(id);
        const next: Todo = { ...todo, ...patch, updatedAt: stamp() };
        if (patch.title !== undefined) {
          next.title = patch.title.trim();
          if (!next.title) throw new Error('Title must not be empty');
        }
        if (patch.listId !== undefined) requireList(patch.listId);
        if (patch.checklist !== undefined) next.checklist = cleanChecklist(patch.checklist);
        // A changed date or list re-sorts the todo by date.
        if (next.date !== todo.date || next.listId !== todo.listId) {
          next.sortKey = keyByDate(next.listId, next.date, id);
        }
        await saveTodo(next);
      },

      async toggleChecklistItem(todoId, itemId) {
        const todo = requireTodo(todoId);
        const checklist = todo.checklist.map((item) =>
          item.id === itemId ? { ...item, done: !item.done } : item,
        );
        await saveTodo({ ...todo, checklist, updatedAt: stamp() });
      },

      async toggleDone(id) {
        const todo = requireTodo(id);
        await saveTodo({ ...todo, done: !todo.done, updatedAt: stamp() });
      },

      async deleteTodo(id) {
        const todo = requireTodo(id);
        const now = stamp();
        await saveTodo({ ...todo, updatedAt: now, deletedAt: now });
      },

      async moveTodo(id, target) {
        const todo = requireTodo(id);
        const t = today();
        const date = target.week === null ? null : dateForDrop(todo, target.week);
        const { todos } = get();
        const column = () =>
          columnTodos(Object.values(todos), t, todo.listId, target.week).filter((x) => x.id !== id);
        const prev = target.prevId ? todos[target.prevId] : undefined;
        const next = target.nextId ? todos[target.nextId] : undefined;

        let sortKey: string;
        if (!prev && !next) {
          sortKey = keyAfterAll(column().map((x) => x.sortKey));
        } else {
          // Overdue todos are pinned to the top and ignore sort keys, so they are not
          // usable as neighbours: dropping among them means "top of the normal todos".
          const prevKey = prev && !isOverdue(prev, t) ? prev.sortKey : null;
          let nextKey = next && !isOverdue(next, t) ? next.sortKey : null;
          if (next && isOverdue(next, t)) {
            nextKey = column().find((x) => !isOverdue(x, t))?.sortKey ?? null;
          }
          sortKey = keyBetween(prevKey, nextKey);
        }
        await saveTodo({ ...todo, date, sortKey, updatedAt: stamp() });
      },

      addTag(name, color) {
        return addNamed(get().tags, name, color, saveTag);
      },

      async updateTag(id, patch) {
        const tag = get().tags[id];
        if (!tag) throw new Error(`Unknown tag ${id}`);
        await saveTag({ ...tag, ...cleanNamedPatch(patch), updatedAt: stamp() });
      },

      async deleteTag(id) {
        const tag = get().tags[id];
        if (!tag) throw new Error(`Unknown tag ${id}`);
        const now = stamp();
        // Todos keep the tag id; deleted tags are simply not shown. This avoids
        // rewriting (and later syncing) every tagged todo.
        await saveTag({ ...tag, updatedAt: now, deletedAt: now });
      },

      addList(name, color) {
        return addNamed(get().lists, name, color, saveList);
      },

      async updateList(id, patch) {
        const list = requireList(id);
        await saveList({ ...list, ...cleanNamedPatch(patch), updatedAt: stamp() });
      },

      async deleteList(id) {
        const list = requireList(id);
        if (Object.keys(get().lists).length <= 1) {
          throw new Error('The last list cannot be deleted');
        }
        const now = stamp();
        for (const todo of Object.values(get().todos)) {
          if (todo.listId === id) await saveTodo({ ...todo, updatedAt: now, deletedAt: now });
        }
        await saveList({ ...list, updatedAt: now, deletedAt: now });
      },

      async applyRemote(changes) {
        const current = get();
        const fresh = <T extends Todo | Tag | TodoList>(items: T[], live: Record<string, T>) =>
          items.filter((r) => {
            const local = live[r.id];
            return !local || newerOf(local, r) === r;
          });
        const todos = fresh(changes.todos, current.todos);
        const tags = fresh(changes.tags, current.tags);
        const lists = fresh(changes.lists, current.lists);
        const count = todos.length + tags.length + lists.length;
        if (count === 0) return 0;
        await repo.upsertMany({ todos, tags, lists });
        const merge = <T extends Todo | Tag | TodoList>(map: Record<string, T>, items: T[]) => {
          const next = { ...map };
          for (const r of items) {
            if (r.deletedAt === null) next[r.id] = r;
            else delete next[r.id];
          }
          return next;
        };
        set((s) => ({
          todos: merge(s.todos, todos),
          tags: merge(s.tags, tags),
          lists: merge(s.lists, lists),
        }));
        return count;
      },
    };
  });
}

export type OrganizerStore = ReturnType<typeof createOrganizerStore>;
