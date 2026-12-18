import { useCallback, useMemo, useState } from 'react';
import { parseQuickAdd, type QuickParseResult } from '../../domain/quickAddParse';
import type { IsoDate } from '../../domain/types';
import { useSortedLists } from '../lists/useSortedLists';
import { useSortedTags } from '../tags/useSortedTags';

/**
 * Parses a quick-add text against the current tags and lists. Dismissed chips stay
 * dismissed until the text is cleared.
 */
export function useQuickParse(text: string, today: IsoDate) {
  const tags = useSortedTags();
  const lists = useSortedLists();
  const [ignore, setIgnore] = useState<ReadonlySet<string>>(new Set());
  const activeIgnore = text.trim() ? ignore : EMPTY;
  if (!text.trim() && ignore.size > 0) setIgnore(EMPTY);

  const result: QuickParseResult = useMemo(
    () => parseQuickAdd(text, { today, tags, lists, ignore: activeIgnore }),
    [text, today, tags, lists, activeIgnore],
  );
  const dismiss = useCallback((key: string) => setIgnore((s) => new Set(s).add(key)), []);
  return { result, dismiss };
}

const EMPTY: ReadonlySet<string> = new Set();
