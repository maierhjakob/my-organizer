import { useMemo } from 'react';
import type { TodoList } from '../../domain/types';
import { sortedLists } from '../../store/organizerStore';
import { useOrganizer } from '../../store/StoreContext';

export function useSortedLists(): TodoList[] {
  const lists = useOrganizer((s) => s.lists);
  return useMemo(() => sortedLists(lists), [lists]);
}
