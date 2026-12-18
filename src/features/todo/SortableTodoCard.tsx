import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { IsoDate, Tag, Todo } from '../../domain/types';
import { TodoCard } from './TodoCard';

interface Props {
  todo: Todo;
  tags: Record<string, Tag>;
  today: IsoDate;
  onToggleDone: (id: string) => void;
  onOpen: (id: string) => void;
}

export function SortableTodoCard({ todo, tags, today, onToggleDone, onOpen }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: todo.id,
  });
  return (
    <TodoCard
      ref={setNodeRef}
      todo={todo}
      tags={tags}
      today={today}
      ghost={isDragging}
      onToggleDone={() => onToggleDone(todo.id)}
      onOpen={() => onOpen(todo.id)}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
    />
  );
}
