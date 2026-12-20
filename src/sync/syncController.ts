import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { v7 as uuidv7 } from 'uuid';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { OrganizerRepository } from '../data/repository';
import type { OrganizerStore } from '../store/organizerStore';
import { createDriveFolders, createDriveProvider, type DriveFolders } from './driveProvider';
import type { GoogleAuth } from './googleAuth';
import { AuthRequiredError, NoAccessError, SetupError, type SyncProvider } from './provider';
import { inviteLink, parseJoinInput } from './shareLinks';
import { type AccountMeta, emptyAccountMeta, syncAccount } from './syncAccount';
import { emptyMeta, type SyncMeta } from './syncEngine';

export type SyncPhase = 'off' | 'idle' | 'syncing' | 'needsAuth' | 'error';

export interface SyncStatus {
  phase: SyncPhase;
  lastSyncAt: string | null;
  error: string | null;
  /** The sign-in failed because Google Cloud is not set up for this app/key. */
  setupError: boolean;
  devices: number;
  /** Shared folders (ids) this account cannot reach any more. */
  noAccess: string[];
  /** Folder id from an invite link that was opened, until joined or dismissed. */
  pendingJoin: string | null;
}

const KEYS = {
  enabled: 'myorganizer.sync.enabled',
  meta: 'myorganizer.sync.meta',
  shareMeta: 'myorganizer.sync.shareMeta',
  pendingJoin: 'myorganizer.sync.pendingJoin',
  lastSyncAt: 'myorganizer.sync.lastSyncAt',
  deviceId: 'myorganizer.deviceId',
};

/** Local changes are uploaded this long after the last edit. */
const DEBOUNCE_MS = 3000;
/** Pull other devices' changes this often while the app is visible. */
const POLL_MS = 5 * 60_000;

function deviceId(): string {
  let id = localStorage.getItem(KEYS.deviceId);
  if (!id) {
    id = uuidv7();
    localStorage.setItem(KEYS.deviceId, id);
  }
  return id;
}

function deviceName(): string {
  const platform = Capacitor.getPlatform();
  if (platform !== 'web') return platform === 'android' ? 'Android' : 'iOS';
  const ua = navigator.userAgent;
  const os = /Mac/.test(ua)
    ? 'Mac'
    : /Windows/.test(ua)
      ? 'Windows'
      : /Linux/.test(ua)
        ? 'Linux'
        : '';
  return `Browser${os ? ` (${os})` : ''}`;
}

function readMeta(): AccountMeta {
  try {
    const priv: SyncMeta = {
      ...emptyMeta(),
      ...JSON.parse(localStorage.getItem(KEYS.meta) ?? '{}'),
    };
    const shares = JSON.parse(localStorage.getItem(KEYS.shareMeta) ?? '{}');
    return { private: priv, shares };
  } catch {
    return emptyAccountMeta();
  }
}

function writeMeta(meta: AccountMeta) {
  localStorage.setItem(KEYS.meta, JSON.stringify(meta.private));
  localStorage.setItem(KEYS.shareMeta, JSON.stringify(meta.shares));
}

/** An invite link opened the app (?join=…): remember it and clean up the address. */
function takeJoinFromUrl(): void {
  const params = new URLSearchParams(window.location.search);
  const id = parseJoinInput(params.get('join') ?? '');
  if (!params.has('join')) return;
  params.delete('join');
  const query = params.toString();
  history.replaceState(
    null,
    '',
    window.location.pathname + (query ? `?${query}` : '') + window.location.hash,
  );
  if (id) localStorage.setItem(KEYS.pendingJoin, id);
}

/** Where invite links point: this web app, or the published one from the native apps. */
function appUrl(): string | undefined {
  return Capacitor.isNativePlatform()
    ? undefined
    : `${window.location.origin}${import.meta.env.BASE_URL}`;
}

/** The folder name says what it is, for people looking at their Drive. */
const folderName = (listName: string) => `MyOrganizer – ${listName}`;

export class NotASharedListError extends Error {
  constructor() {
    super('This folder is not a MyOrganizer shared list');
    this.name = 'NotASharedListError';
  }
}

export interface DriveAccess {
  /** The private app folder (no id) or a shared list's folder. */
  provider(folderId?: string): SyncProvider;
  folders: DriveFolders;
}

export interface SyncController {
  status: StoreApi<SyncStatus>;
  unavailableReason: GoogleAuth['unavailableReason'];
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  syncNow(): Promise<void>;
  /** Shares a list with `email` (creates its folder on first use). Returns the invite link. */
  shareList(listId: string, email: string, message: (link: string) => string): Promise<string>;
  /** Joins a shared list from an invite link, Drive folder link or folder id. */
  joinList(input: string): Promise<void>;
  dismissPendingJoin(): void;
  inviteLink(folderId: string): string;
}

export function createSyncController(
  store: OrganizerStore,
  repo: OrganizerRepository,
  auth: GoogleAuth,
  driveFor: (auth: GoogleAuth) => DriveAccess = (a) => ({
    provider: (folderId) => createDriveProvider((r) => a.token(r), undefined, folderId),
    folders: createDriveFolders((r) => a.token(r)),
  }),
): SyncController {
  takeJoinFromUrl();
  const enabled = () => localStorage.getItem(KEYS.enabled) === '1';
  // Web: back from signing in at Google, which is how sync gets switched on there.
  if (auth.signedInByRedirect) localStorage.setItem(KEYS.enabled, '1');
  const status = createStore<SyncStatus>()(() => ({
    phase: enabled() ? 'idle' : 'off',
    lastSyncAt: localStorage.getItem(KEYS.lastSyncAt),
    error: null,
    setupError: false,
    devices: 0,
    noAccess: [],
    pendingJoin: localStorage.getItem(KEYS.pendingJoin),
  }));
  const drive = driveFor(auth);

  let running: Promise<void> | null = null;
  let again = false;
  let applying = false;
  let debounce: ReturnType<typeof setTimeout> | undefined;

  async function run(): Promise<void> {
    if (!enabled() || auth.unavailableReason) return;
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      do {
        again = false;
        status.setState({ phase: 'syncing', error: null });
        try {
          applying = true;
          const result = await syncAccount(
            {
              store,
              repo,
              privateProvider: drive.provider(),
              folderProvider: (folderId) => drive.provider(folderId),
              deviceId: deviceId(),
              deviceName: deviceName(),
              now: () => new Date(),
            },
            readMeta(),
          );
          writeMeta(result.meta);
          const lastSyncAt = new Date().toISOString();
          localStorage.setItem(KEYS.lastSyncAt, lastSyncAt);
          status.setState({
            phase: 'idle',
            lastSyncAt,
            devices: result.devices,
            noAccess: result.noAccess,
          });
        } catch (e) {
          again = false;
          if (e instanceof AuthRequiredError) status.setState({ phase: 'needsAuth' });
          else
            status.setState({ phase: 'error', error: e instanceof Error ? e.message : String(e) });
        } finally {
          applying = false;
        }
      } while (again && enabled());
    })().finally(() => {
      running = null;
    });
    return running;
  }

  // Upload shortly after local edits (changes applied by the sync itself are ignored).
  store.subscribe((state, prev) => {
    if (applying || !enabled()) return;
    if (state.todos === prev.todos && state.tags === prev.tags && state.lists === prev.lists)
      return;
    clearTimeout(debounce);
    debounce = setTimeout(() => void run(), DEBOUNCE_MS);
  });
  // Pull when the app comes back, and regularly while it is open.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void run();
  });
  if (Capacitor.isNativePlatform()) void App.addListener('resume', () => void run());
  setInterval(() => {
    if (document.visibilityState === 'visible') void run();
  }, POLL_MS);
  void run();

  const controller: SyncController = {
    status,
    unavailableReason: auth.unavailableReason,
    async connect() {
      try {
        await auth.connect();
      } catch (e) {
        status.setState({
          phase: enabled() ? 'needsAuth' : 'off',
          error: e instanceof AuthRequiredError ? null : e instanceof Error ? e.message : String(e),
          setupError: e instanceof SetupError,
        });
        throw e;
      }
      status.setState({ error: null, setupError: false });
      localStorage.setItem(KEYS.enabled, '1');
      await run();
    },
    async disconnect() {
      localStorage.removeItem(KEYS.enabled);
      localStorage.removeItem(KEYS.meta);
      localStorage.removeItem(KEYS.shareMeta);
      await auth.disconnect().catch(() => {});
      status.setState({ phase: 'off', error: null, devices: 0 });
    },
    syncNow: run,

    async shareList(listId, email, message) {
      const state = store.getState();
      let share = Object.values(state.shares).find(
        (s) => s.listId === listId && s.role === 'owner',
      );
      if (!share) {
        const list = state.lists[listId];
        if (!list) throw new Error(`Unknown list ${listId}`);
        const id = await state.shareableListId(listId);
        const folderId = await drive.folders.create(folderName(list.name), id);
        await state.addShare({ id: folderId, listId: id, role: 'owner', ownerName: null });
        share = store.getState().shares[folderId];
      }
      if (!share) throw new Error('Sharing failed');
      const link = inviteLink(share.id, appUrl());
      await drive.folders.invite(share.id, email.trim(), message(link));
      await run();
      return link;
    },

    async joinList(input) {
      const folderId = parseJoinInput(input);
      if (!folderId) throw new NotASharedListError();
      const state = store.getState();
      if (!state.shares[folderId]) {
        const folder = await drive.folders.get(folderId).catch((e) => {
          throw e instanceof NoAccessError ? new NoAccessError() : e;
        });
        if (!folder.listId) throw new NotASharedListError();
        await state.addShare({
          id: folderId,
          listId: folder.listId,
          role: 'member',
          ownerName: folder.ownerName,
        });
      }
      localStorage.removeItem(KEYS.pendingJoin);
      status.setState({ pendingJoin: null });
      await run();
    },

    dismissPendingJoin() {
      localStorage.removeItem(KEYS.pendingJoin);
      status.setState({ pendingJoin: null });
    },

    inviteLink: (folderId) => inviteLink(folderId, appUrl()),
  };

  // Web: opened an invite link, signed in to join it, and are back: finish joining.
  const pending = status.getState().pendingJoin;
  if (auth.signedInByRedirect && pending) {
    void controller.joinList(pending).catch((e) => {
      status.setState({ error: e instanceof Error ? e.message : String(e) });
    });
  }
  return controller;
}
