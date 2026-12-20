import { IonIcon } from '@ionic/react';
import { addOutline, trashOutline } from 'ionicons/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { nextTagColor, TAG_COLORS } from '../../domain/colors';
import type { Tag } from '../../domain/types';

/** Tags and lists share this shape. */
type NamedItem = Tag;

interface Props {
  items: NamedItem[];
  placeholder: string;
  onAdd: (name: string, color: string) => Promise<unknown>;
  onUpdate: (id: string, patch: { name?: string; color?: string }) => Promise<unknown>;
  onDelete: (item: NamedItem) => void;
  /** Hide the delete button (e.g. for the last remaining list). */
  canDelete?: (item: NamedItem) => boolean;
  /** Colours already in use (lists and tags); a new item gets an unused one. */
  usedColors: string[];
}

/** Rename, recolour, delete and add named items (tags or lists). */
export function NamedItemEditor({
  items,
  placeholder,
  onAdd,
  onUpdate,
  onDelete,
  canDelete = () => true,
  usedColors,
}: Props) {
  const { t } = useTranslation();
  const [newName, setNewName] = useState('');

  const add = async () => {
    if (!newName.trim()) return;
    await onAdd(newName, nextTagColor(usedColors));
    setNewName('');
  };

  return (
    <div className="named-editor">
      {items.map((item) => (
        <div key={item.id} className="named-editor__item">
          <div className="named-editor__row">
            <span className="named-editor__dot" style={{ background: item.color }} />
            <input
              className="named-editor__name"
              aria-label={t('settings.name')}
              defaultValue={item.name}
              onBlur={(e) => {
                const name = e.target.value.trim();
                if (name && name !== item.name) void onUpdate(item.id, { name });
                else e.target.value = item.name;
              }}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
            {canDelete(item) && (
              <button
                type="button"
                className="icon-btn icon-btn--danger"
                aria-label={t('common.delete')}
                onClick={() => onDelete(item)}
              >
                <IonIcon icon={trashOutline} />
              </button>
            )}
          </div>
          <div className="color-swatches">
            {TAG_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                className={`color-swatch${color === item.color ? ' color-swatch--selected' : ''}`}
                style={{ background: color }}
                aria-label={color}
                aria-pressed={color === item.color}
                onClick={() => void onUpdate(item.id, { color })}
              />
            ))}
          </div>
        </div>
      ))}
      <form
        className="quick-add"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <div className="quick-add__field">
          <input
            className="quick-add__input"
            placeholder={placeholder}
            aria-label={placeholder}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button
            type="submit"
            className="quick-add__btn"
            disabled={!newName.trim()}
            aria-label={t('common.add')}
          >
            <IonIcon icon={addOutline} />
          </button>
        </div>
      </form>
    </div>
  );
}
