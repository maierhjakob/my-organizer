import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { IonIcon } from '@ionic/react';
import { addOutline } from 'ionicons/icons';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { IsoDate, Tag, Todo } from '../../domain/types';
import { SortableTodoCard } from '../todo/SortableTodoCard';

interface Props {
  columnId: string;
  header: ReactNode;
  todos: Todo[];
  tags: Record<string, Tag>;
  today: IsoDate;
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
  className,
  onAdd,
  onToggleDone,
  onOpen,
}: Props) {
  const { t } = useTranslation();
  const { setNodeRef, isOver } = useDroppable({ id: columnId });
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
      <SortableContext items={todos.map((todo) => todo.id)} strategy={verticalListSortingStrategy}>
        <div className="column__cards">
          {todos.length === 0 && <p className="column__empty">{t('board.empty')}</p>}
          {todos.map((todo) => (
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
    </section>
  );
}
