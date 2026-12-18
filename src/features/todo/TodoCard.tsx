import { forwardRef, type HTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';
import { isOverdue } from '../../domain/rollover';
import type { IsoDate, Tag, Todo } from '../../domain/types';
import { useDateFormat } from '../../hooks/useDateFormat';
import { TagChip } from '../tags/TagChip';
import { CardChecklist } from './CardChecklist';

interface Props extends HTMLAttributes<HTMLDivElement> {
  todo: Todo;
  tags: Record<string, Tag>;
  today: IsoDate;
  onToggleDone?: () => void;
  onOpen?: () => void;
  /** Rendered in the drag overlay. */
  overlay?: boolean;
  /** Placeholder left in the list while this card is being dragged. */
  ghost?: boolean;
}

export const TodoCard = forwardRef<HTMLDivElement, Props>(function TodoCard(
  { todo, tags, today, onToggleDone, onOpen, overlay, ghost, className, ...rest },
  ref,
) {
  const { t } = useTranslation();
  const formatDay = useDateFormat();
  const todoTags = todo.tagIds.map((id) => tags[id]).filter((tag): tag is Tag => !!tag);
  const overdue = isOverdue(todo, today);
  const accent = todoTags[0]?.color;

  const classes = [
    'todo-card',
    todo.done && 'todo-card--done',
    overlay && 'todo-card--overlay',
    ghost && 'todo-card--ghost',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      ref={ref}
      className={classes}
      style={accent ? ({ '--card-accent': accent } as React.CSSProperties) : undefined}
      {...rest}
    >
      <input
        type="checkbox"
        className="todo-card__check"
        checked={todo.done}
        aria-label={t(todo.done ? 'todo.markOpen' : 'todo.markDone')}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        onChange={() => onToggleDone?.()}
      />
      <div className="todo-card__main">
        <button type="button" className="todo-card__body" onClick={onOpen}>
          <span className="todo-card__title">{todo.title}</span>
          {todo.notes && <span className="todo-card__notes">{todo.notes}</span>}
          {(todoTags.length > 0 || todo.date) && (
            <span className="todo-card__meta">
              {todo.date && (
                <span
                  className={`todo-card__date${overdue ? ' todo-card__date--overdue' : ''}${todo.date === today ? ' todo-card__date--today' : ''}`}
                >
                  {overdue
                    ? t('todo.overdueSince', { date: formatDay(todo.date, 'EEE d.M.') })
                    : todo.date === today
                      ? t('board.today')
                      : formatDay(todo.date, 'EEE d.M.')}
                </span>
              )}
              {todoTags.map((tag) => (
                <TagChip key={tag.id} tag={tag} size="small" />
              ))}
            </span>
          )}
        </button>
        <CardChecklist todo={todo} readOnly={overlay} />
      </div>
    </div>
  );
});
