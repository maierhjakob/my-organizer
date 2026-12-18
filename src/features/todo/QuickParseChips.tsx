import { IonIcon } from '@ionic/react';
import { calendarOutline, closeOutline } from 'ionicons/icons';
import { useTranslation } from 'react-i18next';
import type { QuickToken } from '../../domain/quickAddParse';
import { useDateFormat } from '../../hooks/useDateFormat';
import { useOrganizer } from '../../store/StoreContext';

interface Props {
  tokens: QuickToken[];
  /** Tapping a chip puts its word back into the title. */
  onDismiss: (key: string) => void;
}

/** Preview of what the quick-add text was read as: date, #tags and @list. */
export function QuickParseChips({ tokens, onDismiss }: Props) {
  const { t } = useTranslation();
  const formatDate = useDateFormat();
  const tags = useOrganizer((s) => s.tags);
  const lists = useOrganizer((s) => s.lists);
  if (tokens.length === 0) return null;

  return (
    <div className="parse-chips">
      {tokens.map((token) => {
        let label: string;
        let color: string | undefined;
        if (token.kind === 'date') {
          label = token.date === null ? t('todo.noDate') : formatDate(token.date, 'EEE d.M.');
        } else if (token.kind === 'tag') {
          label = `#${tags[token.tagId]?.name ?? token.raw}`;
          color = tags[token.tagId]?.color;
        } else {
          label = `@${lists[token.listId]?.name ?? token.raw}`;
          color = lists[token.listId]?.color;
        }
        return (
          <button
            key={token.key}
            type="button"
            className="parse-chip"
            style={color ? ({ '--tag-color': color } as React.CSSProperties) : undefined}
            title={t('quickAdd.keepAsText', { text: token.raw })}
            aria-label={t('quickAdd.keepAsText', { text: token.raw })}
            onClick={() => onDismiss(token.key)}
          >
            {token.kind === 'date' && <IonIcon icon={calendarOutline} />}
            {label}
            <IonIcon className="parse-chip__x" icon={closeOutline} />
          </button>
        );
      })}
    </div>
  );
}
