import type { SyncState } from './syncFormat';

/**
 * Which records go where: a shared list (its list record and todos, including tombstones)
 * is synced only through its shared folder, everything else through the private app folder.
 * Tags, templates and shares stay private.
 */

/** The private part: everything except the shared lists. */
export function withoutLists(state: SyncState, listIds: ReadonlySet<string>): SyncState {
  if (listIds.size === 0) return state;
  return {
    ...state,
    lists: state.lists.filter((list) => !listIds.has(list.id)),
    todos: state.todos.filter((todo) => !listIds.has(todo.listId)),
  };
}

/** One shared list's part: its list record and its todos, nothing else. */
export function onlyList(state: SyncState, listId: string): SyncState {
  return {
    todos: state.todos.filter((todo) => todo.listId === listId),
    tags: [],
    lists: state.lists.filter((list) => list.id === listId),
    templates: [],
    shares: [],
  };
}
