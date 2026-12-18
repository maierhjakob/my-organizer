import { IonIcon } from '@ionic/react';
import { addOutline } from 'ionicons/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { IsoDate } from '../../domain/types';
import { useOrganizer } from '../../store/StoreContext';
import { QuickParseChips } from './QuickParseChips';
import { useQuickParse } from './useQuickParse';

interface Props {
  today: IsoDate;
  /** New todos go into the selected list. */
  listId: string;
  /** Tags given to new todos (the active filter), so they stay visible. */
  tagIds: string[];
}

/**
 * One-line add: Enter creates a todo, for today unless the text names a date. Words like
 * "morgen", "fr", "24.12.", "#tag" and "@list" are read out of the text (see parseQuickAdd).
 */
export function QuickAdd({ today, listId, tagIds }: Props) {
  const { t } = useTranslation();
  const addTodo = useOrganizer((s) => s.addTodo);
  const [text, setText] = useState('');
  const { result, dismiss } = useQuickParse(text, today);

  const submit = async () => {
    if (!result.title) return;
    await addTodo({
      listId: result.listId ?? listId,
      title: result.title,
      date: result.date === undefined ? today : result.date,
      tagIds: [...new Set([...tagIds, ...result.tagIds])],
    });
    setText('');
  };

  return (
    <form
      className="quick-add"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="quick-add__field">
        <input
          className="quick-add__input"
          value={text}
          placeholder={t('todo.quickAddPlaceholder')}
          aria-label={t('todo.quickAddPlaceholder')}
          onChange={(e) => setText(e.target.value)}
        />
        <button
          type="submit"
          className="quick-add__btn"
          disabled={!result.title}
          aria-label={t('common.add')}
          title={t('common.add')}
        >
          <IonIcon icon={addOutline} />
        </button>
      </div>
      <QuickParseChips tokens={result.tokens} onDismiss={dismiss} />
    </form>
  );
}
