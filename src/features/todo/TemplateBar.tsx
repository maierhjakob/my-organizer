import { IonIcon } from '@ionic/react';
import { addOutline, closeOutline, createOutline, listOutline } from 'ionicons/icons';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { v7 as uuidv7 } from 'uuid';
import { sortedTemplates } from '../../store/organizerStore';
import { useOrganizer } from '../../store/StoreContext';

interface Props {
  /** Texts currently on the checklist; a new template starts with them. */
  currentItems: string[];
  /** Inserts a template's items into the checklist. */
  onInsert: (items: readonly string[]) => void;
}

interface Draft {
  /** null = new template. */
  id: string | null;
  name: string;
  items: { key: string; text: string }[];
}

const keyed = (texts: readonly string[]) => texts.map((text) => ({ key: uuidv7(), text }));

/** Enter would submit the whole todo dialog. */
const noSubmit = (e: React.KeyboardEvent) => {
  if (e.key === 'Enter') e.preventDefault();
};

/**
 * Checklist templates under the checklist: tap a name to insert it, ✎ to edit it in place,
 * "+ Template" to save a new one (pre-filled with the current checklist).
 */
export function TemplateBar({ currentItems, onInsert }: Props) {
  const { t } = useTranslation();
  const templatesById = useOrganizer((s) => s.templates);
  const addTemplate = useOrganizer((s) => s.addTemplate);
  const updateTemplate = useOrganizer((s) => s.updateTemplate);
  const deleteTemplate = useOrganizer((s) => s.deleteTemplate);
  const templates = useMemo(() => sortedTemplates(templatesById), [templatesById]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [newItem, setNewItem] = useState('');

  const open = (next: Draft) => {
    setDraft(next);
    setNewItem('');
  };
  const patch = (p: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...p } : d));
  const addItem = () => {
    const text = newItem.trim();
    if (!draft || !text) return;
    patch({ items: [...draft.items, { key: uuidv7(), text }] });
    setNewItem('');
  };

  const save = async () => {
    if (!draft?.name.trim()) return;
    const items = [...draft.items.map((i) => i.text), newItem];
    if (draft.id) await updateTemplate(draft.id, { name: draft.name, items });
    else await addTemplate(draft.name, items);
    setDraft(null);
  };

  const remove = async () => {
    if (!draft?.id) return;
    if (!window.confirm(t('templates.confirmDelete', { name: draft.name }))) return;
    await deleteTemplate(draft.id);
    setDraft(null);
  };

  if (!draft) {
    return (
      <div className="template-bar">
        {templates.map((template) => (
          <span key={template.id} className="template-chip">
            <button
              type="button"
              className="template-chip__insert"
              title={t('templates.insert', { name: template.name })}
              onClick={() => onInsert(template.items)}
            >
              <IonIcon icon={listOutline} />
              {template.name}
            </button>
            <button
              type="button"
              className="template-chip__edit"
              aria-label={t('templates.edit', { name: template.name })}
              title={t('templates.edit', { name: template.name })}
              onClick={() =>
                open({ id: template.id, name: template.name, items: keyed(template.items) })
              }
            >
              <IonIcon icon={createOutline} />
            </button>
          </span>
        ))}
        <button
          type="button"
          className="template-chip template-chip--new"
          onClick={() => open({ id: null, name: '', items: keyed(currentItems) })}
        >
          <IonIcon icon={addOutline} />
          {t('templates.new')}
        </button>
      </div>
    );
  }

  return (
    <div className="template-editor">
      <div className="template-editor__head">
        <span className="template-editor__title">
          {t(draft.id ? 'templates.editTitle' : 'templates.newTitle')}
        </span>
        <button type="button" className="text-btn" onClick={() => setDraft(null)}>
          {t('common.cancel')}
        </button>
        <button
          type="button"
          className="template-editor__save"
          disabled={!draft.name.trim()}
          onClick={() => void save()}
        >
          {t('common.save')}
        </button>
      </div>
      <input
        className="field"
        value={draft.name}
        placeholder={t('templates.namePlaceholder')}
        aria-label={t('templates.name')}
        onChange={(e) => patch({ name: e.target.value })}
        onKeyDown={noSubmit}
      />
      <div className="checklist-editor">
        {draft.items.map((item) => (
          <div key={item.key} className="checklist-editor__row">
            <input
              className="checklist-editor__text"
              value={item.text}
              aria-label={t('checklist.item')}
              onChange={(e) =>
                patch({
                  items: draft.items.map((i) =>
                    i.key === item.key ? { ...i, text: e.target.value } : i,
                  ),
                })
              }
              onKeyDown={noSubmit}
            />
            <button
              type="button"
              className="icon-btn icon-btn--small"
              aria-label={t('checklist.remove', { text: item.text })}
              title={t('checklist.remove', { text: item.text })}
              onClick={() => patch({ items: draft.items.filter((i) => i.key !== item.key) })}
            >
              <IonIcon icon={closeOutline} />
            </button>
          </div>
        ))}
        <div className="checklist-editor__row">
          <IonIcon className="checklist-editor__plus" icon={addOutline} />
          <input
            className="checklist-editor__text"
            value={newItem}
            placeholder={t('checklist.addPlaceholder')}
            aria-label={t('checklist.addPlaceholder')}
            onChange={(e) => setNewItem(e.target.value)}
            onKeyDown={(e) => {
              noSubmit(e);
              if (e.key === 'Enter') addItem();
            }}
          />
        </div>
      </div>
      {draft.id && (
        <button type="button" className="template-editor__delete" onClick={() => void remove()}>
          {t('templates.delete')}
        </button>
      )}
    </div>
  );
}
