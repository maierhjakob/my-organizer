import type { ChecklistTemplate, Tag, Todo, TodoList } from '../domain/types';
import type { OrganizerRepository, StoredRecords } from './repository';

/** In-memory repository for tests (and as a fallback). */
export class MemoryRepository implements OrganizerRepository {
  readonly todos = new Map<string, Todo>();
  readonly tags = new Map<string, Tag>();
  readonly lists = new Map<string, TodoList>();
  readonly templates = new Map<string, ChecklistTemplate>();

  async loadAll() {
    return {
      todos: [...this.todos.values()],
      tags: [...this.tags.values()],
      lists: [...this.lists.values()],
      templates: [...this.templates.values()],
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

  async upsertTemplate(template: ChecklistTemplate) {
    this.templates.set(template.id, structuredClone(template));
  }

  async upsertMany(records: StoredRecords) {
    for (const t of records.todos) await this.upsertTodo(t);
    for (const t of records.tags) await this.upsertTag(t);
    for (const l of records.lists) await this.upsertList(l);
    for (const t of records.templates) await this.upsertTemplate(t);
  }
}
