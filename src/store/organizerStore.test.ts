import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryRepository } from '../data/memoryRepository';
import { columnTodos } from '../domain/board';
import type { Tag, Todo } from '../domain/types';
import { createOrganizerStore, DEFAULT_LISTS, SEED_TIMESTAMP } from './organizerStore';

const NOW = new Date('2026-12-18T10:00:00'); // Friday
const TODAY = '2026-12-18';
const THIS_WEEK = '2026-12-14';
const NEXT_WEEK = '2026-12-21';
const WEEK_AFTER = '2026-12-28';
const WORK = 'list-arbeit';
const PRIVATE = 'list-privat';

function setup(repo = new MemoryRepository()) {
  let n = 0;
  const store = createOrganizerStore(repo, { now: () => NOW, newId: () => `id${++n}` });
  return { repo, store, s: () => store.getState() };
}

describe('organizer store', () => {
  let ctx: ReturnType<typeof setup>;
  const titles = (week: string | null, listId = WORK) =>
    columnTodos(Object.values(ctx.s().todos), TODAY, listId, week).map((t) => t.title);
  const dateOf = (id: string) => ctx.s().todos[id]?.date;

  beforeEach(async () => {
    ctx = setup();
    await ctx.s().load();
  });

  it('seeds the default lists once with fixed ids and no tags', async () => {
    expect(Object.keys(ctx.s().lists).sort()).toEqual(DEFAULT_LISTS.map((l) => l.id).sort());
    expect(ctx.s().tags).toEqual({});
    await ctx.s().addList('Verein', '#f97316');
    await ctx.s().deleteList(PRIVATE);
    const again = setup(ctx.repo);
    await again.s().load();
    expect(
      Object.values(again.s().lists)
        .map((l) => l.name)
        .sort(),
    ).toEqual(['Arbeit', 'Verein']);
  });

  it('migrates todos from the old Arbeit/Privat tags into lists', async () => {
    const repo = new MemoryRepository();
    const legacyTag = (id: string, name: string): Tag => ({
      id,
      name,
      color: '#000',
      sortKey: 'a0',
      updatedAt: '2026-12-01T00:00:00.000Z',
      deletedAt: null,
    });
    const legacyTodo = (id: string, tagIds: string[]): Todo => ({
      id,
      listId: '',
      title: id,
      notes: '',
      date: null,
      sortKey: 'a0',
      done: false,
      tagIds,
      checklist: [],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
      deletedAt: null,
    });
    await repo.upsertTag(legacyTag('tag-arbeit', 'Arbeit'));
    await repo.upsertTag(legacyTag('tag-privat', 'Privat'));
    await repo.upsertTag(legacyTag('tag-x', 'Dringend'));
    await repo.upsertTodo(legacyTodo('work', ['tag-arbeit', 'tag-x']));
    await repo.upsertTodo(legacyTodo('private', ['tag-privat']));
    await repo.upsertTodo(legacyTodo('untagged', []));

    const m = setup(repo);
    await m.s().load();
    const todos = m.s().todos;
    expect(todos.work?.listId).toBe(WORK);
    expect(todos.work?.tagIds).toEqual(['tag-x']);
    expect(todos.private?.listId).toBe(PRIVATE);
    expect(todos.private?.tagIds).toEqual([]);
    expect(todos.untagged?.listId).toBe(PRIVATE);
    expect(Object.keys(m.s().tags)).toEqual(['tag-x']);
    expect(repo.todos.get('work')?.listId).toBe(WORK);
  });

  it('maps colours of the first design to the current palette', async () => {
    await ctx.s().updateList(WORK, { color: '#3b82f6' });
    const tag = await ctx.s().addTag('Alt', '#ef4444');
    const again = setup(ctx.repo);
    await again.s().load();
    expect(again.s().lists[WORK]?.color).toBe('#3d5a99');
    expect(again.s().tags[tag.id]?.color).toBe('#b5553c');
  });

  it('keeps lists strictly separate', async () => {
    await ctx.s().addTodo({ listId: WORK, title: 'Bericht', date: TODAY });
    await ctx.s().addTodo({ listId: PRIVATE, title: 'Einkaufen', date: TODAY });
    expect(titles(THIS_WEEK, WORK)).toEqual(['Bericht']);
    expect(titles(THIS_WEEK, PRIVATE)).toEqual(['Einkaufen']);
  });

  it('moves a todo to another list, sorted by date there', async () => {
    await ctx.s().addTodo({ listId: PRIVATE, title: 'Mo', date: '2026-12-21' });
    await ctx.s().addTodo({ listId: PRIVATE, title: 'Fr', date: '2026-12-25' });
    const x = await ctx.s().addTodo({ listId: WORK, title: 'Mi', date: '2026-12-23' });
    await ctx.s().updateTodo(x.id, { listId: PRIVATE });
    expect(titles(NEXT_WEEK, WORK)).toEqual([]);
    expect(titles(NEXT_WEEK, PRIVATE)).toEqual(['Mo', 'Mi', 'Fr']);
  });

  it('deletes a list together with its todos, but never the last list', async () => {
    const a = await ctx.s().addTodo({ listId: WORK, title: 'A' });
    const b = await ctx.s().addTodo({ listId: PRIVATE, title: 'B' });
    await ctx.s().deleteList(WORK);
    expect(ctx.s().todos[a.id]).toBeUndefined();
    expect(ctx.repo.todos.get(a.id)?.deletedAt).not.toBeNull();
    expect(ctx.s().todos[b.id]).toBeDefined();
    await expect(ctx.s().deleteList(PRIVATE)).rejects.toThrow();
  });

  it('rejects todos for unknown lists', async () => {
    await expect(ctx.s().addTodo({ listId: 'nope', title: 'X' })).rejects.toThrow();
  });

  it('sorts new todos by date within the week and persists them', async () => {
    await ctx.s().addTodo({ listId: WORK, title: 'Fr', date: '2026-12-25' });
    await ctx.s().addTodo({ listId: WORK, title: 'Mo', date: '2026-12-21' });
    await ctx.s().addTodo({ listId: WORK, title: 'Mi', date: '2026-12-23' });
    await ctx.s().addTodo({ listId: WORK, title: 'Mi2', date: '2026-12-23' });
    await ctx.s().addTodo({ listId: WORK, title: 'Backlog' });
    expect(titles(NEXT_WEEK)).toEqual(['Mo', 'Mi', 'Mi2', 'Fr']);
    expect(titles(null)).toEqual(['Backlog']);

    const reloaded = setup(ctx.repo);
    await reloaded.s().load();
    expect(
      columnTodos(Object.values(reloaded.s().todos), TODAY, WORK, NEXT_WEEK).map((t) => t.title),
    ).toEqual(['Mo', 'Mi', 'Mi2', 'Fr']);
  });

  it('rejects empty titles', async () => {
    await expect(ctx.s().addTodo({ listId: WORK, title: '   ' })).rejects.toThrow();
  });

  it('reorders within a week without changing dates', async () => {
    const mo = await ctx.s().addTodo({ listId: WORK, title: 'Mo', date: '2026-12-21' });
    const mi = await ctx.s().addTodo({ listId: WORK, title: 'Mi', date: '2026-12-23' });
    const fr = await ctx.s().addTodo({ listId: WORK, title: 'Fr', date: '2026-12-25' });
    await ctx.s().moveTodo(fr.id, { week: NEXT_WEEK, prevId: null, nextId: mo.id });
    expect(titles(NEXT_WEEK)).toEqual(['Fr', 'Mo', 'Mi']);
    expect(dateOf(fr.id)).toBe('2026-12-25');
    await ctx.s().moveTodo(mo.id, { week: NEXT_WEEK, prevId: mi.id, nextId: null });
    expect(titles(NEXT_WEEK)).toEqual(['Fr', 'Mi', 'Mo']);
  });

  it('keeps the weekday when moving to another week', async () => {
    const mi = await ctx.s().addTodo({ listId: WORK, title: 'Mi', date: '2026-12-23' });
    await ctx.s().moveTodo(mi.id, { week: WEEK_AFTER });
    expect(dateOf(mi.id)).toBe('2026-12-30');
    expect(titles(WEEK_AFTER)).toEqual(['Mi']);
  });

  it('dates todos from the backlog: today in this week, Monday otherwise', async () => {
    const a = await ctx.s().addTodo({ listId: WORK, title: 'A' });
    const b = await ctx.s().addTodo({ listId: WORK, title: 'B' });
    await ctx.s().moveTodo(a.id, { week: THIS_WEEK });
    await ctx.s().moveTodo(b.id, { week: NEXT_WEEK });
    expect(dateOf(a.id)).toBe(TODAY);
    expect(dateOf(b.id)).toBe(NEXT_WEEK);
    await ctx.s().moveTodo(a.id, { week: null });
    expect(dateOf(a.id)).toBeNull();
    expect(titles(null)).toEqual(['A']);
  });

  it('pins overdue todos and dates them today when they are moved within the week', async () => {
    const normal = await ctx.s().addTodo({ listId: WORK, title: 'Heute', date: TODAY });
    const old = await ctx.s().addTodo({ listId: WORK, title: 'Alt', date: '2026-12-10' });
    expect(titles(THIS_WEEK)).toEqual(['Alt', 'Heute']);
    await ctx.s().moveTodo(old.id, { week: THIS_WEEK, prevId: normal.id, nextId: null });
    expect(dateOf(old.id)).toBe(TODAY);
    expect(titles(THIS_WEEK)).toEqual(['Heute', 'Alt']);
  });

  it('dropping between overdue todos puts the todo on top of the normal ones', async () => {
    const a = await ctx.s().addTodo({ listId: WORK, title: 'A', date: TODAY });
    await ctx.s().addTodo({ listId: WORK, title: 'B', date: TODAY });
    const old1 = await ctx.s().addTodo({ listId: WORK, title: 'Alt1', date: '2026-12-01' });
    const old2 = await ctx.s().addTodo({ listId: WORK, title: 'Alt2', date: '2026-12-02' });
    const c = await ctx.s().addTodo({ listId: WORK, title: 'C', date: TODAY });
    await ctx.s().moveTodo(c.id, { week: THIS_WEEK, prevId: old1.id, nextId: old2.id });
    expect(titles(THIS_WEEK)).toEqual(['Alt1', 'Alt2', 'C', 'A', 'B']);
    expect(dateOf(a.id)).toBe(TODAY);
  });

  it('re-sorts by date when the date is edited', async () => {
    await ctx.s().addTodo({ listId: WORK, title: 'Mo', date: '2026-12-21' });
    await ctx.s().addTodo({ listId: WORK, title: 'Fr', date: '2026-12-25' });
    const x = await ctx.s().addTodo({ listId: WORK, title: 'X' });
    await ctx.s().updateTodo(x.id, { date: '2026-12-23' });
    expect(titles(NEXT_WEEK)).toEqual(['Mo', 'X', 'Fr']);
  });

  it('soft-deletes todos (tombstone kept in storage)', async () => {
    const a = await ctx.s().addTodo({ listId: WORK, title: 'A' });
    await ctx.s().deleteTodo(a.id);
    expect(ctx.s().todos[a.id]).toBeUndefined();
    expect(ctx.repo.todos.get(a.id)?.deletedAt).not.toBeNull();
  });

  it('toggles done and updates fields', async () => {
    const a = await ctx.s().addTodo({ listId: WORK, title: 'A', tagIds: ['tag-a'] });
    await ctx.s().toggleDone(a.id);
    await ctx.s().updateTodo(a.id, { title: 'A2', tagIds: ['tag-b'] });
    const t = ctx.s().todos[a.id];
    expect(t?.done).toBe(true);
    expect(t?.title).toBe('A2');
    expect(t?.tagIds).toEqual(['tag-b']);
  });

  it('keeps a checklist, trimming items and dropping empty ones', async () => {
    const a = await ctx.s().addTodo({
      listId: WORK,
      title: 'Einkaufen',
      checklist: [
        { id: 'i1', text: ' Milch ', done: false },
        { id: 'i2', text: '   ', done: false },
        { id: 'i3', text: 'Brot', done: false },
      ],
    });
    expect(ctx.s().todos[a.id]?.checklist.map((i) => i.text)).toEqual(['Milch', 'Brot']);

    await ctx.s().toggleChecklistItem(a.id, 'i3');
    expect(ctx.s().todos[a.id]?.checklist).toEqual([
      { id: 'i1', text: 'Milch', done: false },
      { id: 'i3', text: 'Brot', done: true },
    ]);
    expect(ctx.repo.todos.get(a.id)?.checklist[1]?.done).toBe(true);

    await ctx.s().updateTodo(a.id, { checklist: [{ id: 'i4', text: 'Käse', done: false }] });
    expect(ctx.s().todos[a.id]?.checklist.map((i) => i.text)).toEqual(['Käse']);
  });

  it('seeds the packing list once and keeps edits and deletions', async () => {
    const packing = ctx.s().templates['template-packing'];
    expect(packing).toMatchObject({ name: 'Packliste', updatedAt: SEED_TIMESTAMP });
    expect(packing?.items[0]).toBe('Reisepass / Ausweis');

    await ctx.s().updateTemplate('template-packing', { items: [' Zelt ', '', 'Schlafsack'] });
    const own = await ctx.s().addTemplate(' Einkauf ', ['Milch', 'Brot']);
    expect(own.name).toBe('Einkauf');
    expect(ctx.s().templates['template-packing']?.items).toEqual(['Zelt', 'Schlafsack']);

    const reloaded = setup(ctx.repo);
    await reloaded.s().load();
    expect(reloaded.s().templates['template-packing']?.items).toEqual(['Zelt', 'Schlafsack']);
    expect(reloaded.s().templates[own.id]?.items).toEqual(['Milch', 'Brot']);

    await reloaded.s().deleteTemplate('template-packing');
    await expect(reloaded.s().addTemplate('  ', [])).rejects.toThrow();
    const again = setup(ctx.repo);
    await again.s().load();
    expect(again.s().templates['template-packing']).toBeUndefined();
  });

  it('adds, renames and deletes tags', async () => {
    const tag = await ctx.s().addTag('Sport', '#f97316');
    await ctx.s().updateTag(tag.id, { name: 'Training' });
    expect(ctx.s().tags[tag.id]?.name).toBe('Training');
    await ctx.s().deleteTag(tag.id);
    expect(ctx.s().tags[tag.id]).toBeUndefined();
  });
});
