import type { Tag, Todo, TodoList } from '../domain/types';
import type { OrganizerRepository } from './repository';

/** In-memory repository for tests (and as a fallback). */
export class MemoryRepository implements OrganizerRepository {
  readonly todos = new Map<string, Todo>();
  readonly tags = new Map<string, Tag>();
  readonly lists = new Map<string, TodoList>();

  async loadAll() {
    return {
      todos: [...this.todos.values()],
      tags: [...this.tags.values()],
      lists: [...this.lists.values()],
    };
  }

  async upsertTodo(todo: Todo) {
    this.todos.set(todo.id, structuredClone(todo));
  }

  async upsertTag(tag: Tag) {
    this.tags.set(tag.id, structuredClone(tag));
  }

  async upsertList(list: TodoList) {
    this.lists.set(list.id, structuredClone(list));
  }

  async upsertMany(records: { todos: Todo[]; tags: Tag[]; lists: TodoList[] }) {
    for (const t of records.todos) await this.upsertTodo(t);
    for (const t of records.tags) await this.upsertTag(t);
    for (const l of records.lists) await this.upsertList(l);
  }
}
