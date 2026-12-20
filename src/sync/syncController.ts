import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { v7 as uuidv7 } from 'uuid';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { OrganizerRepository } from '../data/repository';
import type { OrganizerStore } from '../store/organizerStore';
import { createDriveProvider } from './driveProvider';
import type { GoogleAuth } from './googleAuth';
import { AuthRequiredError, SetupError, type SyncProvider } from './provider';
import { emptyMeta, type SyncMeta, syncOnce } from './syncEngine';

export type SyncPhase = 'off' | 'idle' | 'syncing' | 'needsAuth' | 'error';

export interface SyncStatus {
  phase: SyncPhase;
  lastSyncAt: string | null;
  error: string | null;
  /** The sign-in failed because Google Cloud is not set up for this app/key. */
  setupError: boolean;
  devices: number;
}

const KEYS = {
  enabled: 'myorganizer.sync.enabled',
  meta: 'myorganizer.sync.meta',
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

function readMeta(): SyncMeta {
  try {
    return { ...emptyMeta(), ...JSON.parse(localStorage.getItem(KEYS.meta) ?? '{}') };
  } catch {
    return emptyMeta();
  }
}

export interface SyncController {
  status: StoreApi<SyncStatus>;
  unavailableReason: GoogleAuth['unavailableReason'];
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  syncNow(): Promise<void>;
}

export function createSyncController(
  store: OrganizerStore,
  repo: OrganizerRepository,
  auth: GoogleAuth,
  providerFor: (auth: GoogleAuth) => SyncProvider = (a) => createDriveProvider((r) => a.token(r)),
): SyncController {
  const enabled = () => localStorage.getItem(KEYS.enabled) === '1';
  // Web: back from signing in at Google, which is how sync gets switched on there.
  if (auth.signedInByRedirect) localStorage.setItem(KEYS.enabled, '1');
  const status = createStore<SyncStatus>()(() => ({
    phase: enabled() ? 'idle' : 'off',
    lastSyncAt: localStorage.getItem(KEYS.lastSyncAt),
    error: null,
    setupError: false,
    devices: 0,
  }));
  const provider = providerFor(auth);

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
          const result = await syncOnce(
            {
              store,
              repo,
              provider,
              deviceId: deviceId(),
              deviceName: deviceName(),
              now: () => new Date(),
            },
            readMeta(),
          );
          localStorage.setItem(KEYS.meta, JSON.stringify(result.meta));
          const lastSyncAt = new Date().toISOString();
          localStorage.setItem(KEYS.lastSyncAt, lastSyncAt);
          status.setState({ phase: 'idle', lastSyncAt, devices: result.devices });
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

  return {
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
      await auth.disconnect().catch(() => {});
      status.setState({ phase: 'off', error: null, devices: 0 });
    },
    syncNow: run,
  };
}
