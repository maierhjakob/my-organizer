import type { OrganizerRepository } from '../data/repository';
import type { OrganizerStore } from '../store/organizerStore';
import { diffRemote, isEmpty, withoutOldTombstones } from './merge';
import type { SyncProvider } from './provider';
import {
  deviceFileName,
  isDeviceFileName,
  parseSyncFile,
  type SyncState,
  serializeSyncFile,
} from './syncFormat';

/** What the engine remembers between runs (kept in localStorage). */
export interface SyncMeta {
  /** modifiedTime of other devices' files we already merged, by file id. */
  seen: Record<string, string>;
  /** Hash of what we uploaded last, to skip unchanged uploads. */
  uploadedHash: string | null;
}

export const emptyMeta = (): SyncMeta => ({ seen: {}, uploadedHash: null });

export interface SyncContext {
  store: OrganizerStore;
  repo: OrganizerRepository;
  provider: SyncProvider;
  deviceId: string;
  deviceName: string;
  now: () => Date;
  /** The part of the local data this folder carries (default: everything). */
  select?: (state: SyncState) => SyncState;
}

export interface SyncResult {
  /** Records changed locally by other devices. */
  pulled: number;
  pushed: boolean;
  devices: number;
  meta: SyncMeta;
}

/** Stable serialisation (sorted by id), so equal content gives an equal hash. */
function canonical(state: SyncState): string {
  const byId = <T extends { id: string }>(items: T[]) =>
    [...items].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return JSON.stringify([
    byId(state.todos),
    byId(state.tags),
    byId(state.lists),
    byId(state.templates),
    byId(state.shares),
  ]);
}

/** FNV-1a, enough to detect changes (not for security). */
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${(h >>> 0).toString(16)}-${text.length}`;
}

/**
 * One sync run: merge every other device's file that changed since last time into the
 * local data (last write wins per record), then upload our own file if our data changed.
 */
export async function syncOnce(ctx: SyncContext, meta: SyncMeta): Promise<SyncResult> {
  const next: SyncMeta = { seen: { ...meta.seen }, uploadedHash: meta.uploadedHash };
  const select = ctx.select ?? ((state: SyncState) => state);
  const ownName = deviceFileName(ctx.deviceId);
  const files = await ctx.provider.list();
  const own = files.find((f) => f.name === ownName);
  const others = files.filter((f) => f.name !== ownName && isDeviceFileName(f.name));

  let pulled = 0;
  for (const file of others) {
    if (next.seen[file.id] === file.modifiedTime) continue;
    const remote = parseSyncFile(await ctx.provider.download(file.id));
    // Unknown/newer format: leave it unseen, so it is merged after an app update.
    if (!remote) continue;
    // Only take what belongs in this folder (e.g. one list from a shared folder).
    const changes = diffRemote(await ctx.repo.loadAll(), select(remote));
    if (!isEmpty(changes)) pulled += await ctx.store.getState().applyRemote(changes);
    next.seen[file.id] = file.modifiedTime;
  }
  // Forget files that no longer exist.
  for (const id of Object.keys(next.seen)) {
    if (!others.some((f) => f.id === id)) delete next.seen[id];
  }

  const local = withoutOldTombstones(select(await ctx.repo.loadAll()), ctx.now());
  const localHash = hash(canonical(local));
  let pushed = false;
  if (!own || localHash !== next.uploadedHash) {
    const content = serializeSyncFile({
      deviceId: ctx.deviceId,
      deviceName: ctx.deviceName,
      writtenAt: ctx.now().toISOString(),
      ...local,
    });
    await ctx.provider.write(ownName, content, own?.id);
    next.uploadedHash = localHash;
    pushed = true;
  }
  return { pulled, pushed, devices: others.length + 1, meta: next };
}
