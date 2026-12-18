import { useMemo } from 'react';
import { compareBySortKey } from '../../domain/ordering';
import type { Tag } from '../../domain/types';
import { useOrganizer } from '../../store/StoreContext';

export function useSortedTags(): Tag[] {
  const tags = useOrganizer((s) => s.tags);
  return useMemo(() => Object.values(tags).sort(compareBySortKey), [tags]);
}
