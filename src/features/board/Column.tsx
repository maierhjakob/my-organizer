import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { IonIcon } from '@ionic/react';
import { addOutline, chevronDownOutline, chevronForwardOutline } from 'ionicons/icons';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { IsoDate, Tag, Todo } from '../../domain/types';
import { SortableTodoCard } from '../todo/SortableTodoCard';

interface Props {
  columnId: string;
  header: ReactNode;
  todos: Todo[];
  tags: Record<string, Tag>;
  today: IsoDate;
  /** The todo being dragged, kept visible even while the done section is collapsed. */
  activeId?: string | null;
  className?: string;
  onAdd: () => void;
  onToggleDone: (id: string) => void;
  onOpen: (id: string) => void;
}

/** A droppable, sortable list of todo cards (one day, or the backlog). */
export function Column({
  columnId,
  header,
  todos,
  tags,
  today,
  activeId,
  className,
  onAdd,
  onToggleDone,
  onOpen,
}: Props) {
  const { t } = useTranslation();
  const { setNodeRef, isOver } = useDroppable({ id: columnId });
  const [showDone, setShowDone] = useState(false);
  const doneCount = todos.filter((todo) => todo.done).length;
  // Done todos are sorted to the bottom; hide them unless expanded (but never the dragged one).
  const visible = showDone ? todos : todos.filter((todo) => !todo.done || todo.id === activeId);
  return (
    <section
      ref={setNodeRef}
      className={`column${isOver ? ' column--over' : ''}${className ? ` ${className}` : ''}`}
    >
      <header className="column__header">
        {header}
        <button
          type="button"
          className="icon-btn icon-btn--small"
          onClick={onAdd}
          aria-label={t('todo.new')}
          title={t('todo.new')}
        >
          <IonIcon icon={addOutline} />
        </button>
      </header>
      <SortableContext
        items={visible.map((todo) => todo.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="column__cards">
          {todos.length === 0 && <p className="column__empty">{t('board.empty')}</p>}
          {visible.map((todo) => (
            <SortableTodoCard
              key={todo.id}
              todo={todo}
              tags={tags}
              today={today}
              onToggleDone={onToggleDone}
              onOpen={onOpen}
            />
          ))}
        </div>
      </SortableContext>
      {doneCount > 0 && (
        <button
          type="button"
          className="column__done-toggle"
          aria-expanded={showDone}
          onClick={() => setShowDone((v) => !v)}
        >
          <IonIcon icon={showDone ? chevronDownOutline : chevronForwardOutline} />
          {t(showDone ? 'board.hideDone' : 'board.showDone', { count: doneCount })}
        </button>
      )}
    </section>
  );
}
