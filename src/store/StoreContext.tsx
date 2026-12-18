import { createContext, type ReactNode, useContext } from 'react';
import { useStore } from 'zustand';
import type { OrganizerState, OrganizerStore } from './organizerStore';

const StoreContext = createContext<OrganizerStore | null>(null);

export function StoreProvider({ store, children }: { store: OrganizerStore; children: ReactNode }) {
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useOrganizer<T>(selector: (state: OrganizerState) => T): T {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useOrganizer must be used inside <StoreProvider>');
  return useStore(store, selector);
}

/** The store itself, for reading the current state inside callbacks. */
export function useOrganizerStore(): OrganizerStore {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useOrganizerStore must be used inside <StoreProvider>');
  return store;
}
