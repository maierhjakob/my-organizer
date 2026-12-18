import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sheet } from '../../components/Sheet';
import type { IsoDate } from '../../domain/types';
import { useOrganizer } from '../../store/StoreContext';
import { useSortedLists } from '../lists/useSortedLists';
import { TagChip } from '../tags/TagChip';
import { useSortedTags } from '../tags/useSortedTags';

export type EditTarget =
  | { mode: 'create'; date: IsoDate | null; listId: string; tagIds: string[] }
  | { mode: 'edit'; id: string };

interface Props {
  target: EditTarget | null;
  onClose: () => void;
}

interface Draft {
  listId: string;
  title: string;
  notes: string;
  date: IsoDate | null;
  tagIds: string[];
  done: boolean;
}

export function TodoEditModal({ target, onClose }: Props) {
  const { t } = useTranslation();
  const tags = useSortedTags();
  const lists = useSortedLists();
  const todos = useOrganizer((s) => s.todos);
  const addTodo = useOrganizer((s) => s.addTodo);
  const updateTodo = useOrganizer((s) => s.updateTodo);
  const deleteTodo = useOrganizer((s) => s.deleteTodo);
  const [draft, setDraft] = useState<Draft | null>(null);

  // Initialise the draft whenever the modal opens for a new target, not on every store update.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-initialise only when the target changes
  useEffect(() => {
    if (!target) return setDraft(null);
    if (target.mode === 'create') {
      setDraft({
        listId: target.listId,
        title: '',
        notes: '',
        date: target.date,
        tagIds: target.tagIds,
        done: false,
      });
    } else {
      const todo = todos[target.id];
      if (todo) setDraft({ ...todo });
    }
  }, [target]);

  const patch = (p: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...p } : d));
  const toggleTag = (id: string) =>
    draft &&
    patch({
      tagIds: draft.tagIds.includes(id)
        ? draft.tagIds.filter((x) => x !== id)
        : [...draft.tagIds, id],
    });

  const canSave = !!draft?.title.trim();

  const save = async () => {
    if (!target || !draft || !canSave) return;
    if (target.mode === 'create') await addTodo(draft);
    else await updateTodo(target.id, draft);
    onClose();
  };

  const remove = async () => {
    if (target?.mode !== 'edit') return;
    await deleteTodo(target.id);
    onClose();
  };

  const isEdit = target?.mode === 'edit';

  return (
    <Sheet
      isOpen={target !== null}
      onClose={onClose}
      eyebrow={lists.find((l) => l.id === draft?.listId)?.name}
      title={t(isEdit ? 'todo.edit' : 'todo.new')}
      footer={
        <>
          {isEdit && (
            <button
              type="button"
              className="btn btn--ghost btn--danger"
              onClick={() => void remove()}
            >
              {t('common.delete')}
            </button>
          )}
          <button type="button" className="btn" disabled={!canSave} onClick={() => void save()}>
            {t('common.save')}
          </button>
        </>
      }
    >
      {draft && (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label className="form__field">
            <span className="form__label">{t('todo.title')}</span>
            <input
              className="field field--title"
              value={draft.title}
              // biome-ignore lint/a11y/noAutofocus: the dialog exists to type a title
              autoFocus
              placeholder={t('todo.titlePlaceholder')}
              onChange={(e) => patch({ title: e.target.value })}
            />
          </label>

          <label className="form__field">
            <span className="form__label">{t('todo.notes')}</span>
            <textarea
              className="field"
              rows={2}
              value={draft.notes}
              placeholder={t('todo.notesPlaceholder')}
              onChange={(e) => patch({ notes: e.target.value })}
            />
          </label>

          <div className="form__field">
            <span className="form__label">{t('todo.date')}</span>
            <div className="form__row">
              <input
                type="date"
                className="field field--date"
                aria-label={t('todo.date')}
                value={draft.date ?? ''}
                onChange={(e) => patch({ date: e.target.value || null })}
              />
              <button
                type="button"
                className={`chip-btn${draft.date === null ? ' chip-btn--on' : ''}`}
                onClick={() => patch({ date: null })}
              >
                {t('todo.noDate')}
              </button>
            </div>
          </div>

          <div className="form__field">
            <span className="form__label">{t('todo.list')}</span>
            <div className="chips">
              {lists.map((list) => (
                <TagChip
                  key={list.id}
                  tag={list}
                  selected={draft.listId === list.id}
                  onClick={() => patch({ listId: list.id })}
                />
              ))}
            </div>
          </div>

          {tags.length > 0 && (
            <div className="form__field">
              <span className="form__label">{t('todo.tags')}</span>
              <div className="chips">
                {tags.map((tag) => (
                  <TagChip
                    key={tag.id}
                    tag={tag}
                    selected={draft.tagIds.includes(tag.id)}
                    onClick={() => toggleTag(tag.id)}
                  />
                ))}
              </div>
            </div>
          )}

          {isEdit && (
            <div className="form__switch">
              <span>{t('todo.done')}</span>
              <button
                type="button"
                role="switch"
                aria-checked={draft.done}
                aria-label={t('todo.done')}
                className={`toggle${draft.done ? ' toggle--on' : ''}`}
                onClick={() => patch({ done: !draft.done })}
              />
            </div>
          )}
          {/* Enables submit-on-enter in the title field. */}
          <button type="submit" hidden />
        </form>
      )}
    </Sheet>
  );
}
