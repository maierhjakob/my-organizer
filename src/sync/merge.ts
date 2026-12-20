import type { SyncState } from './syncFormat';

interface Versioned {
  id: string;
  updatedAt: string;
  deletedAt: string | null;
}

/**
 * Last-write-wins per record: the later `updatedAt` wins. On a tie a deletion wins, then a
 * stable comparison of the content, so every device picks the same winner.
 */
export function newerOf<T extends Versioned>(a: T, b: T): T {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b;
  if ((a.deletedAt === null) !== (b.deletedAt === null)) return a.deletedAt !== null ? a : b;
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
}

/** Remote records that should replace (or add to) the local ones. */
function winners<T extends Versioned>(local: T[], remote: T[]): T[] {
  const byId = new Map(local.map((r) => [r.id, r]));
  const changed = new Map<string, T>();
  for (const incoming of remote) {
    const current = changed.get(incoming.id) ?? byId.get(incoming.id);
    if (!current) {
      changed.set(incoming.id, incoming);
      continue;
    }
    if (
      newerOf(current, incoming) === incoming &&
      JSON.stringify(current) !== JSON.stringify(incoming)
    ) {
      changed.set(incoming.id, incoming);
    }
  }
  return [...changed.values()];
}

/** What has to change locally to include `remote`. Empty arrays if nothing is new. */
export function diffRemote(local: SyncState, remote: SyncState): SyncState {
  return {
    todos: winners(local.todos, remote.todos),
    tags: winners(local.tags, remote.tags),
    lists: winners(local.lists, remote.lists),
    templates: winners(local.templates, remote.templates),
    shares: winners(local.shares, remote.shares),
  };
}

export function isEmpty(state: SyncState): boolean {
  return (
    state.todos.length === 0 &&
    state.tags.length === 0 &&
    state.lists.length === 0 &&
    state.templates.length === 0 &&
    state.shares.length === 0
  );
}

export const TOMBSTONE_TTL_DAYS = 60;

/**
 * Drops tombstones older than the TTL from what is uploaded, so device files do not grow
 * forever. A device that was offline for longer than that may bring a deleted record back.
 */
export function withoutOldTombstones(
  state: SyncState,
  now: Date,
  ttlDays = TOMBSTONE_TTL_DAYS,
): SyncState {
  const cutoff = new Date(now.getTime() - ttlDays * 86_400_000).toISOString();
  const keep = <T extends Versioned>(items: T[]) =>
    items.filter((r) => r.deletedAt === null || r.deletedAt >= cutoff);
  return {
    todos: keep(state.todos),
    tags: keep(state.tags),
    lists: keep(state.lists),
    templates: keep(state.templates),
    shares: keep(state.shares),
  };
}
