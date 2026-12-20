import { IonIcon } from '@ionic/react';
import { closeOutline, peopleOutline } from 'ionicons/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NoAccessError } from '../../sync/provider';
import { useSyncController, useSyncStatus } from '../../sync/SyncContext';
import { NotASharedListError } from '../../sync/syncController';

/**
 * Shown after opening an invite link (?join=…): join the shared list, signing in to Google
 * first if needed (on the web joining then finishes by itself after the sign-in).
 */
export function JoinBanner() {
  const { t } = useTranslation();
  const controller = useSyncController();
  const status = useSyncStatus();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!controller || controller.unavailableReason || !status.pendingJoin) return null;
  const pending = status.pendingJoin;
  const signedIn =
    status.phase === 'idle' || status.phase === 'syncing' || status.phase === 'error';

  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      if (signedIn) await controller.joinList(pending);
      else await controller.connect();
    } catch (e) {
      if (e instanceof NoAccessError) setError(t('sharing.error.noAccess'));
      else if (e instanceof NotASharedListError) setError(t('sharing.error.notShared'));
      else setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sync-banner sync-banner--join" role="status">
      <IonIcon icon={peopleOutline} aria-hidden="true" />
      <span className="sync-banner__text">{error ?? t('sharing.banner')}</span>
      <button
        type="button"
        className="sync-banner__btn"
        disabled={busy}
        onClick={() => void join()}
      >
        {t(signedIn ? 'sharing.join' : 'sharing.signInAndJoin')}
      </button>
      <button
        type="button"
        className="icon-btn icon-btn--small"
        aria-label={t('common.close')}
        onClick={() => controller.dismissPendingJoin()}
      >
        <IonIcon icon={closeOutline} />
      </button>
    </div>
  );
}
