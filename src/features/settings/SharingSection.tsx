import { IonIcon } from '@ionic/react';
import { peopleOutline } from 'ionicons/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ListShare, TodoList } from '../../domain/types';
import { useOrganizer } from '../../store/StoreContext';
import { AuthRequiredError, NoAccessError } from '../../sync/provider';
import { useSyncController, useSyncStatus } from '../../sync/SyncContext';
import { NotASharedListError } from '../../sync/syncController';
import { useSortedLists } from '../lists/useSortedLists';

/** Error text for sharing and joining. */
function useErrorText() {
  const { t } = useTranslation();
  return (e: unknown) => {
    if (e instanceof NoAccessError) return t('sharing.error.noAccess');
    if (e instanceof NotASharedListError) return t('sharing.error.notShared');
    if (e instanceof AuthRequiredError) return t('sharing.error.signIn');
    return t('sync.status.error', { message: e instanceof Error ? e.message : String(e) });
  };
}

/**
 * Shared lists: share a list with someone (by email, through a Drive folder), see who shared
 * what with you, stop sharing / leave, join from an invite link.
 */
export function SharingSection() {
  const { t } = useTranslation();
  const controller = useSyncController();
  const status = useSyncStatus();
  const lists = useSortedLists();
  const shares = useOrganizer((s) => s.shares);
  const errorText = useErrorText();
  const [joinInput, setJoinInput] = useState('');
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  if (!controller || controller.unavailableReason) return null;
  const connected = status.phase !== 'off';

  const shareOf = (list: TodoList) => Object.values(shares).find((s) => s.listId === list.id);

  const join = async () => {
    setJoinBusy(true);
    setJoinError(null);
    try {
      await controller.joinList(joinInput);
      setJoinInput('');
    } catch (e) {
      setJoinError(errorText(e));
    } finally {
      setJoinBusy(false);
    }
  };

  return (
    <section className="settings-section">
      <h4 className="settings-section__title">{t('sharing.title')}</h4>
      <p className="settings-section__hint">{t('sharing.hint')}</p>
      {!connected ? (
        <p className="sync-card sync-card--muted">{t('sharing.connectFirst')}</p>
      ) : (
        <div className="sync-card share-card">
          {lists.map((list) => (
            <ShareRow
              key={list.id}
              list={list}
              share={shareOf(list)}
              noAccess={status.noAccess.includes(shareOf(list)?.id ?? '')}
            />
          ))}
          <div className="share-join">
            <span className="share-join__label">{t('sharing.joinLabel')}</span>
            <div className="share-form">
              <input
                className="field"
                value={joinInput}
                placeholder={t('sharing.joinPlaceholder')}
                aria-label={t('sharing.joinLabel')}
                onChange={(e) => setJoinInput(e.target.value)}
              />
              <button
                type="button"
                className="btn"
                disabled={joinBusy || !joinInput.trim()}
                onClick={() => void join()}
              >
                {t('sharing.join')}
              </button>
            </div>
            {joinError && <p className="sync-card__error">{joinError}</p>}
          </div>
        </div>
      )}
    </section>
  );
}

function ShareRow({
  list,
  share,
  noAccess,
}: {
  list: TodoList;
  share: ListShare | undefined;
  noAccess: boolean;
}) {
  const { t } = useTranslation();
  const controller = useSyncController();
  const endShare = useOrganizer((s) => s.endShare);
  const errorText = useErrorText();
  const [inviting, setInviting] = useState(false);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);

  const invite = async () => {
    if (!controller) return;
    setBusy(true);
    setNote(null);
    try {
      await controller.shareList(list.id, email, (link) =>
        t('sharing.inviteMessage', { name: list.name, link }),
      );
      setNote({ text: t('sharing.invited', { email: email.trim() }) });
      setEmail('');
      setInviting(false);
    } catch (e) {
      setNote({ text: errorText(e), error: true });
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    if (!controller || !share) return;
    const link = controller.inviteLink(share.id);
    try {
      await navigator.clipboard.writeText(link);
      setNote({ text: t('sharing.copied') });
    } catch {
      window.prompt(t('sharing.copyLink'), link);
    }
  };

  const end = () => {
    if (!share) return;
    const question =
      share.role === 'owner'
        ? t('sharing.confirmStop', { name: list.name })
        : t('sharing.confirmLeave', { name: list.name });
    if (window.confirm(question)) void endShare(share.id);
  };

  let state: string;
  if (!share) state = t('sharing.notShared');
  else if (share.role === 'owner') state = t('sharing.sharedByMe');
  else state = t('sharing.sharedBy', { name: share.ownerName ?? '?' });

  return (
    <div className="share-row">
      <div className="share-row__head">
        <span className="pill-tabs__dot" style={{ background: list.color }} />
        <span className="share-row__name">{list.name}</span>
        {share && <IonIcon className="share-row__icon" icon={peopleOutline} />}
        <span className="share-row__state">{state}</span>
      </div>
      {noAccess && <p className="sync-card__error">{t('sharing.lostAccess')}</p>}
      <div className="share-row__actions">
        {(!share || share.role === 'owner') && !inviting && (
          <button type="button" className="text-btn" onClick={() => setInviting(true)}>
            {t(share ? 'sharing.inviteMore' : 'sharing.share')}
          </button>
        )}
        {share?.role === 'owner' && (
          <button type="button" className="text-btn" onClick={() => void copyLink()}>
            {t('sharing.copyLink')}
          </button>
        )}
        {share && (
          <button type="button" className="text-btn text-btn--danger" onClick={end}>
            {t(share.role === 'owner' ? 'sharing.stop' : 'sharing.leave')}
          </button>
        )}
      </div>
      {inviting && (
        <div className="share-form">
          <input
            className="field"
            type="email"
            value={email}
            placeholder={t('sharing.emailPlaceholder')}
            aria-label={t('sharing.emailPlaceholder')}
            // biome-ignore lint/a11y/noAutofocus: opened by tapping "Share"
            autoFocus
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void invite();
            }}
          />
          <button
            type="button"
            className="btn"
            disabled={busy || !/^\S+@\S+\.\S+$/.test(email.trim())}
            onClick={() => void invite()}
          >
            {t('sharing.invite')}
          </button>
        </div>
      )}
      {note && <p className={note.error ? 'sync-card__error' : 'share-row__note'}>{note.text}</p>}
    </div>
  );
}
