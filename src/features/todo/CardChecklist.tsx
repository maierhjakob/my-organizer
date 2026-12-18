import { IonIcon } from '@ionic/react';
import { checkboxOutline, chevronDownOutline, chevronForwardOutline } from 'ionicons/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Todo } from '../../domain/types';
import { useOrganizer } from '../../store/StoreContext';

/** Keeps taps and keys on the checklist from starting a card drag. */
const stop = (e: React.SyntheticEvent) => e.stopPropagation();

interface Props {
  todo: Todo;
  /** Read-only (drag overlay). */
  readOnly?: boolean;
}

/** "☑ 2/5" on a card; expands to the items, which can be ticked right there. */
export function CardChecklist({ todo, readOnly }: Props) {
  const { t } = useTranslation();
  const toggleItem = useOrganizer((s) => s.toggleChecklistItem);
  const [open, setOpen] = useState(false);
  const items = todo.checklist;
  if (items.length === 0) return null;
  const doneCount = items.filter((item) => item.done).length;
  const complete = doneCount === items.length;

  return (
    <div className="card-checklist">
      <button
        type="button"
        className={`card-checklist__toggle${complete ? ' card-checklist__toggle--complete' : ''}`}
        aria-expanded={open}
        aria-label={t('checklist.progress', { done: doneCount, total: items.length })}
        disabled={readOnly}
        onPointerDown={stop}
        onKeyDown={stop}
        onClick={(e) => {
          stop(e);
          setOpen((v) => !v);
        }}
      >
        <IonIcon icon={checkboxOutline} />
        {doneCount}/{items.length}
        {!readOnly && <IonIcon icon={open ? chevronDownOutline : chevronForwardOutline} />}
      </button>
      {open && !readOnly && (
        <ul className="card-checklist__items">
          {items.map((item) => (
            <li key={item.id}>
              <label
                className={`card-checklist__item${item.done ? ' card-checklist__item--done' : ''}`}
                onPointerDown={stop}
                onKeyDown={stop}
              >
                <input
                  type="checkbox"
                  checked={item.done}
                  onChange={() => void toggleItem(todo.id, item.id)}
                />
                <span>{item.text}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
