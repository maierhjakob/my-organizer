import { IonIcon } from '@ionic/react';
import { addOutline } from 'ionicons/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { IsoDate } from '../../domain/types';
import { useOrganizer } from '../../store/StoreContext';

interface Props {
  today: IsoDate;
  /** New todos go into the selected list. */
  listId: string;
  /** Tags given to new todos (the active filter), so they stay visible. */
  tagIds: string[];
}

/** One-line add: Enter creates a todo for today. */
export function QuickAdd({ today, listId, tagIds }: Props) {
  const { t } = useTranslation();
  const addTodo = useOrganizer((s) => s.addTodo);
  const [title, setTitle] = useState('');

  const submit = async () => {
    if (!title.trim()) return;
    await addTodo({ listId, title, date: today, tagIds });
    setTitle('');
  };

  return (
    <form
      className="quick-add"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <input
        className="quick-add__input"
        value={title}
        placeholder={t('todo.quickAddPlaceholder')}
        aria-label={t('todo.quickAddPlaceholder')}
        onChange={(e) => setTitle(e.target.value)}
      />
      <button
        type="submit"
        className="quick-add__btn"
        disabled={!title.trim()}
        aria-label={t('common.add')}
        title={t('common.add')}
      >
        <IonIcon icon={addOutline} />
      </button>
    </form>
  );
}
