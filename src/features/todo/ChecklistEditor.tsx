import { IonIcon } from '@ionic/react';
import { addOutline, briefcaseOutline, closeOutline } from 'ionicons/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { v7 as uuidv7 } from 'uuid';
import { packingList, withTemplate } from '../../domain/packingList';
import type { ChecklistItem } from '../../domain/types';

interface Props {
  items: ChecklistItem[];
  onChange: (items: ChecklistItem[]) => void;
}

/**
 * Checklist in the todo dialog: tick, rename, remove, and add items (Enter adds).
 * "Packing list" appends the default packing list.
 */
export function ChecklistEditor({ items, onChange }: Props) {
  const { t, i18n } = useTranslation();
  const [newText, setNewText] = useState('');

  const update = (id: string, patch: Partial<ChecklistItem>) =>
    onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  const add = () => {
    const text = newText.trim();
    if (!text) return;
    onChange([...items, { id: uuidv7(), text, done: false }]);
    setNewText('');
  };

  return (
    <div className="checklist-editor">
      {items.map((item) => (
        <div key={item.id} className="checklist-editor__row">
          <input
            type="checkbox"
            checked={item.done}
            aria-label={item.text}
            onChange={() => update(item.id, { done: !item.done })}
          />
          <input
            className={`checklist-editor__text${item.done ? ' checklist-editor__text--done' : ''}`}
            value={item.text}
            aria-label={t('checklist.item')}
            onChange={(e) => update(item.id, { text: e.target.value })}
            onKeyDown={(e) => {
              // Enter would submit the whole dialog.
              if (e.key === 'Enter') e.preventDefault();
            }}
          />
          <button
            type="button"
            className="icon-btn icon-btn--small"
            aria-label={t('checklist.remove', { text: item.text })}
            title={t('checklist.remove', { text: item.text })}
            onClick={() => onChange(items.filter((i) => i.id !== item.id))}
          >
            <IonIcon icon={closeOutline} />
          </button>
        </div>
      ))}
      <div className="checklist-editor__row">
        <IonIcon className="checklist-editor__plus" icon={addOutline} />
        <input
          className="checklist-editor__text"
          value={newText}
          placeholder={t('checklist.addPlaceholder')}
          aria-label={t('checklist.addPlaceholder')}
          onChange={(e) => setNewText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
          onBlur={add}
        />
      </div>
      <button
        type="button"
        className="checklist-editor__template"
        onClick={() =>
          onChange(
            withTemplate(items, packingList(i18n.language), (text) => ({
              id: uuidv7(),
              text,
              done: false,
            })),
          )
        }
      >
        <IonIcon icon={briefcaseOutline} />
        {t('checklist.packingList')}
      </button>
    </div>
  );
}
