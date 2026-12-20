import type { OrganizerRepository } from '../data/repository';
import type { OrganizerStore } from '../store/organizerStore';
import { NoAccessError, type SyncProvider } from './provider';
import { onlyList, withoutLists } from './shareScope';
import { emptyMeta, type SyncMeta, syncOnce } from './syncEngine';

export interface AccountSyncContext {
  store: OrganizerStore;
  repo: OrganizerRepository;
  /** The private app folder. */
  privateProvider: SyncProvider;
  /** A shared list's folder. */
  folderProvider: (folderId: string) => SyncProvider;
  deviceId: string;
  deviceName: string;
  now: () => Date;
}

export interface AccountMeta {
  private: SyncMeta;
  /** Per shared folder id. */
  shares: Record<string, SyncMeta>;
}

export const emptyAccountMeta = (): AccountMeta => ({ private: emptyMeta(), shares: {} });

export interface AccountSyncResult {
  meta: AccountMeta;
  /** Devices in the private folder (this account's devices). */
  devices: number;
  /** Shared folders this account cannot reach (unshared, deleted). */
  noAccess: string[];
}

async function liveShares(repo: OrganizerRepository) {
  return (await repo.loadAll()).shares.filter((share) => share.deletedAt === null);
}

/**
 * One sync run for the account: the private folder (everything except shared lists), then
 * every shared list's folder (only that list). Shares arriving through the private sync
 * (joined on another device) are synced in the same run.
 */
export async function syncAccount(
  ctx: AccountSyncContext,
  meta: AccountMeta,
): Promise<AccountSyncResult> {
  const sharedIds = new Set((await liveShares(ctx.repo)).map((share) => share.listId));
  const base = {
    store: ctx.store,
    repo: ctx.repo,
    deviceId: ctx.deviceId,
    deviceName: ctx.deviceName,
    now: ctx.now,
  };
  const priv = await syncOnce(
    {
      ...base,
      provider: ctx.privateProvider,
      select: (state) => withoutLists(state, sharedIds),
    },
    meta.private,
  );

  const shares: Record<string, SyncMeta> = {};
  const noAccess: string[] = [];
  for (const share of await liveShares(ctx.repo)) {
    try {
      const result = await syncOnce(
        {
          ...base,
          provider: ctx.folderProvider(share.id),
          select: (state) => onlyList(state, share.listId),
        },
        meta.shares[share.id] ?? emptyMeta(),
      );
      shares[share.id] = result.meta;
    } catch (e) {
      if (!(e instanceof NoAccessError)) throw e;
      noAccess.push(share.id);
      if (meta.shares[share.id]) shares[share.id] = meta.shares[share.id] as SyncMeta;
    }
  }
  return { meta: { private: priv.meta, shares }, devices: priv.devices, noAccess };
}
