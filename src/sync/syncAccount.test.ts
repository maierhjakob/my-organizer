import { describe, expect, it } from 'vitest';
import { MemoryRepository } from '../data/memoryRepository';
import { createOrganizerStore } from '../store/organizerStore';
import { MemoryDrive } from './memoryProvider';
import { NoAccessError } from './provider';
import { type AccountMeta, emptyAccountMeta, syncAccount } from './syncAccount';

/** Shared folders by id, reachable by every account (access checks are not simulated). */
type Folders = Map<string, MemoryDrive>;

/** A device of an account: its own database, the account's private Drive, shared folders. */
async function device(
  name: string,
  privateDrive: MemoryDrive,
  folders: Folders,
  clock: { t: number },
) {
  const repo = new MemoryRepository();
  let n = 0;
  const now = () => new Date(clock.t);
  const store = createOrganizerStore(repo, { now, newId: () => `${name}-${++n}` });
  await store.getState().load();
  let meta: AccountMeta = emptyAccountMeta();
  return {
    store,
    repo,
    async sync() {
      const result = await syncAccount(
        {
          store,
          repo,
          privateProvider: privateDrive.provider(),
          folderProvider: (id) => {
            const folder = folders.get(id);
            if (!folder) {
              return {
                list: async () => {
                  throw new NoAccessError();
                },
                download: async () => '',
                write: async () => {
                  throw new NoAccessError();
                },
              };
            }
            return folder.provider();
          },
          deviceId: name,
          deviceName: name,
          now,
        },
        meta,
      );
      meta = result.meta;
      return result;
    },
    titles: (listId: string) =>
      Object.values(store.getState().todos)
        .filter((t) => t.listId === listId)
        .map((t) => t.title)
        .sort(),
  };
}

function setup() {
  const clock = { t: Date.parse('2026-12-20T09:00:00.000Z') };
  const tick = () => {
    clock.t += 60_000;
  };
  return { clock, tick, folders: new Map() as Folders };
}

describe('shared lists', () => {
  it('syncs a shared list between two accounts and keeps everything else private', async () => {
    const { clock, tick, folders } = setup();
    const myDrive = new MemoryDrive();
    const partnerDrive = new MemoryDrive();
    const phone = await device('phone', myDrive, folders, clock);
    const laptop = await device('laptop', myDrive, folders, clock);
    const partner = await device('partner', partnerDrive, folders, clock);

    // Private todos on both sides, in lists with the same (default) id.
    await phone.store.getState().addTodo({ listId: 'list-privat', title: 'Milch' });
    await phone.store.getState().addTodo({ listId: 'list-arbeit', title: 'Bericht' });
    await partner.store.getState().addTodo({ listId: 'list-privat', title: 'Geheim' });

    // I share my "Privat": it moves to its own id first, then gets a folder.
    const listId = await phone.store.getState().shareableListId('list-privat');
    expect(listId).not.toBe('list-privat');
    folders.set('folder-1', new MemoryDrive());
    await phone.store.getState().addShare({
      id: 'folder-1',
      listId,
      role: 'owner',
      ownerName: null,
    });
    await phone.sync();

    // The partner joins via the invite.
    await partner.store.getState().addShare({
      id: 'folder-1',
      listId,
      role: 'member',
      ownerName: 'Jakob',
    });
    await partner.sync();
    expect(partner.titles(listId)).toEqual(['Milch']);
    expect(partner.store.getState().lists[listId]?.name).toBe('Privat');
    // Nothing private crossed over, in either direction.
    expect(partner.titles('list-arbeit')).toEqual([]);
    expect(partner.titles('list-privat')).toEqual(['Geheim']);
    const sharedFiles = [...(folders.get('folder-1')?.files.values() ?? [])].map((f) => f.content);
    expect(sharedFiles.join()).not.toContain('Bericht');
    expect(sharedFiles.join()).not.toContain('Geheim');

    // The partner adds something; my laptop learns about the share privately and gets it.
    tick();
    await partner.store.getState().addTodo({ listId, title: 'Brot' });
    await partner.sync();
    await phone.sync();
    await laptop.sync();
    await laptop.sync();
    expect(phone.titles(listId)).toEqual(['Brot', 'Milch']);
    expect(laptop.titles(listId)).toEqual(['Brot', 'Milch']);
    expect(laptop.titles('list-arbeit')).toEqual(['Bericht']);
    // The shared list is not in my private folder.
    const privateFiles = [...myDrive.files.values()].map((f) => f.content).join();
    expect(privateFiles).not.toContain('Brot');
  });

  it('leaving removes the list only for the one who leaves', async () => {
    const { clock, tick, folders } = setup();
    const owner = await device('owner', new MemoryDrive(), folders, clock);
    const partnerDrive = new MemoryDrive();
    const partner = await device('partner', partnerDrive, folders, clock);
    const partnerTablet = await device('tablet', partnerDrive, folders, clock);

    const list = await owner.store.getState().addList('Einkauf', '#000');
    await owner.store.getState().addTodo({ listId: list.id, title: 'Milch' });
    folders.set('f', new MemoryDrive());
    await owner.store
      .getState()
      .addShare({ id: 'f', listId: list.id, role: 'owner', ownerName: null });
    await owner.sync();
    await partner.store
      .getState()
      .addShare({ id: 'f', listId: list.id, role: 'member', ownerName: 'Owner' });
    await partner.sync();
    await partnerTablet.sync();
    expect(partnerTablet.titles(list.id)).toEqual(['Milch']);

    // "Deleting" a joined list leaves it: gone for the partner (both devices), kept for me.
    tick();
    await partner.store.getState().deleteList(list.id);
    expect(partner.store.getState().lists[list.id]).toBeUndefined();
    await partner.sync();
    await partnerTablet.sync();
    await owner.sync();
    expect(partnerTablet.store.getState().lists[list.id]).toBeUndefined();
    expect(partnerTablet.titles(list.id)).toEqual([]);
    expect(owner.titles(list.id)).toEqual(['Milch']);
  });

  it('moving a todo out of a shared list removes it there', async () => {
    const { clock, tick, folders } = setup();
    const owner = await device('owner', new MemoryDrive(), folders, clock);
    const partner = await device('partner', new MemoryDrive(), folders, clock);
    const list = await owner.store.getState().addList('Einkauf', '#000');
    const todo = await owner.store.getState().addTodo({ listId: list.id, title: 'Geschenk' });
    folders.set('f', new MemoryDrive());
    await owner.store
      .getState()
      .addShare({ id: 'f', listId: list.id, role: 'owner', ownerName: null });
    await owner.sync();
    await partner.store
      .getState()
      .addShare({ id: 'f', listId: list.id, role: 'member', ownerName: 'Owner' });
    await partner.sync();
    expect(partner.titles(list.id)).toEqual(['Geschenk']);

    tick();
    await owner.store.getState().updateTodo(todo.id, { listId: 'list-privat' });
    await owner.sync();
    await partner.sync();
    expect(partner.titles(list.id)).toEqual([]);
    expect(owner.titles('list-privat')).toEqual(['Geschenk']);
  });

  it('reports shared folders it cannot reach without failing the sync', async () => {
    const { clock, folders } = setup();
    const me = await device('me', new MemoryDrive(), folders, clock);
    const list = await me.store.getState().addList('Weg', '#000');
    await me.store
      .getState()
      .addShare({ id: 'gone', listId: list.id, role: 'member', ownerName: null });
    const result = await me.sync();
    expect(result.noAccess).toEqual(['gone']);
  });
});
