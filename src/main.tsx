import { Capacitor } from '@capacitor/core';
import { setupIonicReact } from '@ionic/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { v7 as uuidv7 } from 'uuid';

import '@ionic/react/css/core.css';
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/source-serif-4';
import './theme/app.css';

import { App } from './App';
import { openSqliteRepository } from './data/sqliteRepository';
import i18n from './i18n';
import { initTheme } from './platform/theme';
import { startDeepLinks, startWidgetSync } from './platform/widgetSync';
import { createOrganizerStore } from './store/organizerStore';
import { StoreProvider } from './store/StoreContext';
import { createGoogleAuth } from './sync/googleAuth';
import { SyncControllerProvider } from './sync/SyncContext';
import { createSyncController, type SyncController } from './sync/syncController';

// iOS mode on all platforms: calmer base styling (no uppercase buttons, no ripples).
setupIonicReact({ mode: 'ios' });
// Light/dark before the first render (setting in Einstellungen → Darstellung).
initTheme();

async function bootstrap() {
  const root = createRoot(document.getElementById('root') as HTMLElement);
  try {
    const repo = await openSqliteRepository();
    const store = createOrganizerStore(repo, {
      now: () => new Date(),
      newId: () => uuidv7(),
      language: () => i18n.language,
    });
    await store.getState().load();
    // Android home screen widget + its deep links (no-ops on the web).
    await startWidgetSync(store, i18n).catch((e) => console.warn('Widget sync failed', e));
    void startDeepLinks();
    // Google Drive sync (runs only once the user connected it in the settings).
    let sync: SyncController | null = null;
    try {
      sync = createSyncController(store, repo, createGoogleAuth());
    } catch (e) {
      console.warn('Sync unavailable', e);
    }
    root.render(
      <StrictMode>
        <StoreProvider store={store}>
          <SyncControllerProvider controller={sync}>
            <App />
          </SyncControllerProvider>
        </StoreProvider>
      </StrictMode>,
    );
  } catch (e) {
    console.error(e);
    root.render(<p style={{ padding: 16 }}>{i18n.t('error.storage', { message: String(e) })}</p>);
  }
}

void bootstrap();

// Web build: offline support (service worker in public/sw.js).
if (import.meta.env.PROD && Capacitor.getPlatform() === 'web' && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
}
