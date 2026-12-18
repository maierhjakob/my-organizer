import type { Tag, Todo, TodoList } from '../domain/types';

/**
 * Persistence boundary. The UI and store never talk to SQLite directly, so storage can be
 * swapped and a sync engine (Google Drive) can be layered on later.
 *
 * Records are never hard-deleted here: a deletion is an upsert with `deletedAt` set,
 * so tombstones survive and can be synced to other devices.
 */
export interface OrganizerRepository {
  /** All records, including soft-deleted ones. */
  loadAll(): Promise<{ todos: Todo[]; tags: Tag[]; lists: TodoList[] }>;
  upsertTodo(todo: Todo): Promise<void>;
  upsertTag(tag: Tag): Promise<void>;
  upsertList(list: TodoList): Promise<void>;
  /** Writes many records at once (sync), persisting only once. */
  upsertMany(records: { todos: Todo[]; tags: Tag[]; lists: TodoList[] }): Promise<void>;
}
