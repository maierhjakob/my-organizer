import type { ChecklistTemplate, ListShare, Tag, Todo, TodoList } from '../domain/types';

/** Everything the repository stores, including soft-deleted records. */
export interface StoredRecords {
  todos: Todo[];
  tags: Tag[];
  lists: TodoList[];
  templates: ChecklistTemplate[];
  shares: ListShare[];
}

/**
 * Persistence boundary. The UI and store never talk to SQLite directly, so storage can be
 * swapped and a sync engine (Google Drive) can be layered on later.
 *
 * Records are never hard-deleted here: a deletion is an upsert with `deletedAt` set,
 * so tombstones survive and can be synced to other devices.
 */
export interface OrganizerRepository {
  /** All records, including soft-deleted ones. */
  loadAll(): Promise<StoredRecords>;
  upsertTodo(todo: Todo): Promise<void>;
  upsertTag(tag: Tag): Promise<void>;
  upsertList(list: TodoList): Promise<void>;
  upsertTemplate(template: ChecklistTemplate): Promise<void>;
  upsertShare(share: ListShare): Promise<void>;
  /**
   * Removes a list and its todos from this device without leaving tombstones (leaving a
   * shared list must not delete it for the others).
   */
  purgeList(listId: string): Promise<void>;
  /** Writes many records at once (sync), persisting only once. */
  upsertMany(records: StoredRecords): Promise<void>;
}
