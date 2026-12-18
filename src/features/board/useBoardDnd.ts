import {
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  rectIntersection,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { useCallback, useRef, useState } from 'react';
import { useOrganizer } from '../../store/StoreContext';
import { type Columns, isColumnId, moveAcross, reorderWithin, resolveDrop } from './dragModel';

/**
 * Prefer the card under the pointer; fall back to the column (for empty columns and
 * the space below the last card).
 */
const collisionDetection: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const collisions = hits.length > 0 ? hits : rectIntersection(args);
  const cards = collisions.filter((c) => !isColumnId(String(c.id)));
  return cards.length > 0 ? cards : collisions;
};

/**
 * Multi-column drag & drop. While dragging, a local copy of the columns is updated so cards
 * visibly move between days; on drop, the move is persisted with its new neighbours.
 */
export function useBoardDnd(baseColumns: Columns) {
  const moveTodo = useOrganizer((s) => s.moveTodo);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dragColumns, setDragColumns] = useState<Columns | null>(null);
  const startColumns = useRef<Columns | null>(null);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // Long-press on touch devices, so normal swipes keep scrolling.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragStart = useCallback(
    ({ active }: DragStartEvent) => {
      startColumns.current = baseColumns;
      setDragColumns(baseColumns);
      setActiveId(String(active.id));
      navigator.vibrate?.(10);
    },
    [baseColumns],
  );

  const onDragOver = useCallback(({ active, over }: DragOverEvent) => {
    if (!over) return;
    setDragColumns((cols) => (cols ? moveAcross(cols, String(active.id), String(over.id)) : cols));
  }, []);

  const reset = useCallback(() => {
    setActiveId(null);
    setDragColumns(null);
    startColumns.current = null;
  }, []);

  const onDragEnd = useCallback(
    ({ active, over }: DragEndEvent) => {
      const id = String(active.id);
      const start = startColumns.current;
      let end = dragColumns;
      if (end && over) end = reorderWithin(end, id, String(over.id));
      const move = start && end ? resolveDrop(start, end, id) : null;
      if (move && end) {
        // Keep the dropped order visible until the store has updated.
        setDragColumns(end);
        void moveTodo(id, move).finally(reset);
      } else {
        reset();
      }
    },
    [dragColumns, moveTodo, reset],
  );

  return {
    columns: dragColumns ?? baseColumns,
    activeId,
    dndContextProps: {
      sensors,
      collisionDetection,
      onDragStart,
      onDragOver,
      onDragEnd,
      onDragCancel: reset,
    },
  };
}
