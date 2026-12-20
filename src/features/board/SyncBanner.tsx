import { IonIcon } from '@ionic/react';
import { cloudOfflineOutline } from 'ionicons/icons';
import { useTranslation } from 'react-i18next';
import { useSyncController, useSyncStatus } from '../../sync/SyncContext';

/**
 * Shown on the board while sync is switched on but the Google sign-in has expired (on the
 * web after about an hour), so nobody has to dig into the settings to resume syncing.
 */
export function SyncBanner() {
  const { t } = useTranslation();
  const controller = useSyncController();
  const status = useSyncStatus();
  if (!controller || status.phase !== 'needsAuth') return null;
  return (
    <div className="sync-banner" role="status">
      <IonIcon icon={cloudOfflineOutline} aria-hidden="true" />
      <span className="sync-banner__text">{t('sync.banner')}</span>
      <button
        type="button"
        className="sync-banner__btn"
        onClick={() => void controller.connect().catch(() => {})}
      >
        {t('sync.reconnect')}
      </button>
    </div>
  );
}
