import { IonIcon } from '@ionic/react';
import { peopleOutline } from 'ionicons/icons';
import { useTranslation } from 'react-i18next';
import { sharedListIds } from '../../store/organizerStore';
import { useOrganizer } from '../../store/StoreContext';
import { useSortedLists } from './useSortedLists';

interface Props {
  activeListId: string;
  onChange: (listId: string) => void;
}

/** Pill tabs switching between the strictly separated lists (Arbeit / Privat / …). */
export function ListSwitcher({ activeListId, onChange }: Props) {
  const { t } = useTranslation();
  const lists = useSortedLists();
  const shared = sharedListIds(useOrganizer((s) => s.shares));
  return (
    <div className="pill-tabs" role="tablist" aria-label={t('lists.switch')}>
      {lists.map((list) => {
        const active = list.id === activeListId;
        return (
          <button
            key={list.id}
            type="button"
            role="tab"
            aria-selected={active}
            className={`pill-tabs__tab${active ? ' pill-tabs__tab--on' : ''}`}
            onClick={() => onChange(list.id)}
          >
            <span className="pill-tabs__dot" style={{ background: list.color }} />
            {list.name}
            {shared.has(list.id) && (
              <IonIcon className="pill-tabs__shared" icon={peopleOutline} aria-hidden="true" />
            )}
          </button>
        );
      })}
    </div>
  );
}
