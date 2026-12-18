import { describe, expect, it } from 'vitest';
import { MemoryRepository } from '../data/memoryRepository';
import { createOrganizerStore } from '../store/organizerStore';
import { MemoryDrive } from './memoryProvider';
import { emptyMeta, type SyncMeta, syncOnce } from './syncEngine';

/** A simulated device with its own clock, database and sync state. */
async function device(drive: MemoryDrive, name: string, clock: { t: number }) {
  const repo = new MemoryRepository();
  let n = 0;
  const now = () => new Date(clock.t);
  const store = createOrganizerStore(repo, { now, newId: () => `${name}-${++n}` });
  await store.getState().load();
  let meta: SyncMeta = emptyMeta();
  const ctx = { store, repo, provider: drive.provider(), deviceId: name, deviceName: name, now };
  return {
    store,
    repo,
    async sync() {
      const result = await syncOnce(ctx, meta);
      meta = result.meta;
      return result;
    },
    titles: (listId = 'list-arbeit') =>
      Object.values(store.getState().todos)
        .filter((t) => t.listId === listId)
        .map((t) => t.title + (t.done ? ' ✓' : ''))
        .sort(),
  };
}

function setup() {
  const drive = new MemoryDrive();
  const clock = { t: Date.parse('2026-12-18T09:00:00.000Z') };
  const tick = () => {
    clock.t += 60_000;
  };
  return { drive, clock, tick };
}

describe('syncOnce', () => {
  it('brings two devices to the same state', async () => {
    const { drive, clock, tick } = setup();
    const phone = await device(drive, 'phone', clock);
    const laptop = await device(drive, 'laptop', clock);

    await phone.store.getState().addTodo({ listId: 'list-arbeit', title: 'Vom Handy' });
    tick();
    await laptop.store.getState().addTodo({ listId: 'list-arbeit', title: 'Vom Laptop' });

    await phone.sync();
    const r = await laptop.sync();
    expect(r.pulled).toBe(1);
    await phone.sync();

    expect(phone.titles()).toEqual(['Vom Handy', 'Vom Laptop']);
    expect(laptop.titles()).toEqual(phone.titles());
    expect(drive.files.size).toBe(2);
  });

  it('keeps the later change and syncs deletions', async () => {
    const { drive, clock, tick } = setup();
    const phone = await device(drive, 'phone', clock);
    const laptop = await device(drive, 'laptop', clock);
    const a = await phone.store.getState().addTodo({ listId: 'list-arbeit', title: 'A' });
    const b = await phone.store.getState().addTodo({ listId: 'list-arbeit', title: 'B' });
    await phone.sync();
    await laptop.sync();

    tick();
    await laptop.store.getState().updateTodo(a.id, { title: 'A alt' });
    tick();
    await phone.store.getState().updateTodo(a.id, { title: 'A neu' });
    await phone.store.getState().deleteTodo(b.id);

    await laptop.sync();
    await phone.sync();
    await laptop.sync();

    expect(phone.titles()).toEqual(['A neu']);
    expect(laptop.titles()).toEqual(['A neu']);
  });

  it('does not let freshly seeded default lists undo a rename', async () => {
    const { drive, clock, tick } = setup();
    const phone = await device(drive, 'phone', clock);
    tick();
    await phone.store.getState().updateList('list-arbeit', { name: 'Job' });
    await phone.sync();

    tick();
    const tablet = await device(drive, 'tablet', clock); // seeded later
    await tablet.sync();
    await phone.sync();

    expect(tablet.store.getState().lists['list-arbeit']?.name).toBe('Job');
    expect(phone.store.getState().lists['list-arbeit']?.name).toBe('Job');
  });

  it('skips work when nothing changed', async () => {
    const { drive, clock } = setup();
    const phone = await device(drive, 'phone', clock);
    const laptop = await device(drive, 'laptop', clock);
    await phone.store.getState().addTodo({ listId: 'list-privat', title: 'X' });
    await phone.sync();
    await laptop.sync();
    await phone.sync();

    const again = await phone.sync();
    expect(again).toMatchObject({ pulled: 0, pushed: false, devices: 2 });
    expect((await laptop.sync()).pushed).toBe(false);
  });

  it('does not overwrite a local edit made while the remote file was older', async () => {
    const { drive, clock, tick } = setup();
    const phone = await device(drive, 'phone', clock);
    const laptop = await device(drive, 'laptop', clock);
    const a = await phone.store.getState().addTodo({ listId: 'list-arbeit', title: 'A' });
    await phone.sync();
    await laptop.sync();
    tick();
    await laptop.store.getState().toggleDone(a.id);
    await laptop.sync(); // phone's (older) file must not revert it
    expect(laptop.titles()).toEqual(['A ✓']);
    await phone.sync();
    expect(phone.titles()).toEqual(['A ✓']);
  });
});
