import type { Todo } from './types';

let counter = 0;

export function makeTodo(overrides: Partial<Todo> = {}): Todo {
  counter++;
  return {
    id: `t${counter}`,
    listId: 'list-a',
    title: `Todo ${counter}`,
    notes: '',
    date: null,
    sortKey: 'a0',
    done: false,
    tagIds: [],
    checklist: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    deletedAt: null,
    ...overrides,
  };
}
