import { createContext, type ReactNode, useContext } from 'react';
import { type StoreApi, useStore } from 'zustand';
import type { SyncController, SyncStatus } from './syncController';

const Ctx = createContext<SyncController | null>(null);

export function SyncControllerProvider({
  controller,
  children,
}: {
  controller: SyncController | null;
  children: ReactNode;
}) {
  return <Ctx.Provider value={controller}>{children}</Ctx.Provider>;
}

/** The sync controller, or null if sync could not be set up. */
export function useSyncController(): SyncController | null {
  return useContext(Ctx);
}

const OFF: SyncStatus = {
  phase: 'off',
  lastSyncAt: null,
  error: null,
  setupError: false,
  devices: 0,
  noAccess: [],
  pendingJoin: null,
};
const offStore: StoreApi<SyncStatus> = {
  getState: () => OFF,
  getInitialState: () => OFF,
  setState: () => {},
  subscribe: () => () => {},
};

export function useSyncStatus(): SyncStatus {
  const controller = useContext(Ctx);
  return useStore(controller?.status ?? offStore);
}
