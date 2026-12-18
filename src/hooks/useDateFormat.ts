import { format } from 'date-fns';
import { de, enUS } from 'date-fns/locale';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import type { IsoDate } from '../domain/types';
import { parseIsoDate } from '../domain/week';

/** Formats an ISO day with the current UI language. */
export function useDateFormat() {
  const { i18n } = useTranslation();
  const locale = i18n.language === 'en' ? enUS : de;
  return useCallback(
    (day: IsoDate, pattern: string) => format(parseIsoDate(day), pattern, { locale }),
    [locale],
  );
}
