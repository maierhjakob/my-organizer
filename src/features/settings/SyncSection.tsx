import { format, isToday } from 'date-fns';
import { de, enUS } from 'date-fns/locale';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSyncController, useSyncStatus } from '../../sync/SyncContext';

/** Google Drive sync: connect, status, sync now, disconnect. */
export function SyncSection() {
  const { t, i18n } = useTranslation();
  const controller = useSyncController();
  const status = useSyncStatus();
  const [busy, setBusy] = useState(false);
  const locale = i18n.language === 'en' ? enUS : de;

  const reason = controller ? controller.unavailableReason : 'platform';
  const lastSync = status.lastSyncAt ? new Date(status.lastSyncAt) : null;
  const when = lastSync
    ? format(lastSync, isToday(lastSync) ? 'HH:mm' : 'EEE d.M., HH:mm', { locale })
    : null;

  const connect = async () => {
    setBusy(true);
    try {
      await controller?.connect();
    } catch {
      // Status shows the outcome.
    } finally {
      setBusy(false);
    }
  };

  let text: string;
  switch (status.phase) {
    case 'off':
      text = t('sync.status.off');
      break;
    case 'syncing':
      text = t('sync.status.syncing');
      break;
    case 'needsAuth':
      text = t('sync.status.needsAuth');
      break;
    case 'error':
      text = t('sync.status.error', { message: status.error ?? '' });
      break;
    default:
      text = when ? t('sync.status.idle', { time: when }) : t('sync.status.connected');
  }

  return (
    <section className="settings-section">
      <h4 className="settings-section__title">{t('sync.title')}</h4>
      <p className="settings-section__hint">{t('sync.hint')}</p>
      {reason ? (
        <p className="sync-card sync-card--muted">{t(`sync.unavailable.${reason}`)}</p>
      ) : (
        <div className="sync-card">
          <div className="sync-card__status">
            <span className={`sync-dot sync-dot--${status.phase}`} aria-hidden="true" />
            <span>{text}</span>
            {status.phase === 'idle' && status.devices > 1 && (
              <span className="sync-card__devices">
                {t('sync.devices', { count: status.devices })}
              </span>
            )}
          </div>
          {status.phase === 'off' && status.error && (
            <p className="sync-card__error">
              {status.setupError
                ? t('sync.setupError')
                : t('sync.status.error', { message: status.error })}
            </p>
          )}
          <div className="sync-card__actions">
            {status.phase === 'off' && (
              <button type="button" className="btn" disabled={busy} onClick={connect}>
                {t('sync.connect')}
              </button>
            )}
            {status.phase === 'needsAuth' && (
              <button type="button" className="btn" disabled={busy} onClick={connect}>
                {t('sync.reconnect')}
              </button>
            )}
            {(status.phase === 'idle' ||
              status.phase === 'error' ||
              status.phase === 'syncing') && (
              <button
                type="button"
                className="btn"
                disabled={status.phase === 'syncing'}
                onClick={() => void controller?.syncNow()}
              >
                {t('sync.syncNow')}
              </button>
            )}
            {status.phase !== 'off' && (
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => {
                  if (window.confirm(t('sync.confirmDisconnect'))) void controller?.disconnect();
                }}
              >
                {t('sync.disconnect')}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
