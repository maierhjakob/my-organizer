import { addDays, addWeeks, getISODay, isValid, parse } from 'date-fns';
import type { IsoDate } from './types';
import { parseIsoDate, toIsoDate, weekStartOf } from './week';

/** Something recognised in the quick-add text (shown as a chip, removable). */
export type QuickToken =
  | { key: string; kind: 'date'; raw: string; date: IsoDate | null }
  | { key: string; kind: 'tag'; raw: string; tagId: string }
  | { key: string; kind: 'list'; raw: string; listId: string };

export interface QuickParseResult {
  /** The text without the recognised words. */
  title: string;
  /** undefined = no date word; null = backlog ("irgendwann"). */
  date: IsoDate | null | undefined;
  tagIds: string[];
  listId: string | undefined;
  tokens: QuickToken[];
}

export interface Named {
  id: string;
  name: string;
}

export interface QuickParseContext {
  today: IsoDate;
  tags: readonly Named[];
  lists: readonly Named[];
  /** Token keys the user dismissed: these words stay in the title. */
  ignore?: ReadonlySet<string>;
}

/** ISO weekday (1 = Monday) by word. */
const WEEKDAYS: Record<string, number> = {
  montag: 1,
  dienstag: 2,
  mittwoch: 3,
  donnerstag: 4,
  freitag: 5,
  samstag: 6,
  sonntag: 7,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
  sunday: 7,
};

/**
 * Short weekday forms. They are also ordinary words ("do the dishes", "mach das so"), so they
 * are not recognised as the first word of the text.
 */
const SHORT_WEEKDAYS: Record<string, number> = {
  mo: 1,
  di: 2,
  mi: 3,
  do: 4,
  fr: 5,
  sa: 6,
  so: 7,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
  sun: 7,
};

const RELATIVE: Record<string, number> = {
  heute: 0,
  today: 0,
  morgen: 1,
  tomorrow: 1,
  tmr: 1,
  übermorgen: 2,
};

const BACKLOG = new Set(['irgendwann', 'someday']);
const NEXT = new Set(['nächste', 'naechste', 'next']);
const WEEK = new Set(['woche', 'week']);
const DAY_UNITS = new Set(['tag', 'tagen', 'tage', 'day', 'days']);
const WEEK_UNITS = new Set(['woche', 'wochen', 'week', 'weeks']);

/** Strips punctuation a word may carry in normal writing ("morgen," → "morgen"). */
function clean(word: string): string {
  return word.toLowerCase().replace(/[,;:!?]+$/, '');
}

function normalizeName(name: string): string {
  return name.toLowerCase().replace(/\s+/g, '');
}

/** Exact name match, otherwise a unique prefix match. */
function findByName<T extends Named>(items: readonly T[], query: string): T | undefined {
  const q = normalizeName(query);
  if (!q) return undefined;
  const exact = items.find((item) => normalizeName(item.name) === q);
  if (exact) return exact;
  const prefixed = items.filter((item) => normalizeName(item.name).startsWith(q));
  return prefixed.length === 1 ? prefixed[0] : undefined;
}

/** "24.12.", "24.12", "24.12.27", "24.12.2027"; without a year: the next such day. */
function parseNumericDate(word: string, today: IsoDate): IsoDate | undefined {
  const m = /^(\d{1,2})\.(\d{1,2})\.?(\d{2}|\d{4})?$/.exec(word);
  if (!m) return undefined;
  const [, day, month, yearText] = m;
  const todayDate = parseIsoDate(today);
  const toDate = (year: number) => {
    const date = parse(`${day}.${month}.${year}`, 'd.M.yyyy', todayDate);
    return isValid(date) ? toIsoDate(date) : undefined;
  };
  if (yearText) return toDate(yearText.length === 2 ? 2000 + Number(yearText) : Number(yearText));
  const thisYear = toDate(todayDate.getFullYear());
  if (thisYear === undefined || thisYear >= today) return thisYear;
  return toDate(todayDate.getFullYear() + 1);
}

function nextWeekday(today: IsoDate, isoDay: number): IsoDate {
  const diff = (isoDay - getISODay(parseIsoDate(today)) + 7) % 7;
  return toIsoDate(addDays(parseIsoDate(today), diff));
}

interface DateMatch {
  date: IsoDate | null;
  /** Number of words consumed. */
  length: number;
}

function matchDate(words: string[], i: number, today: IsoDate): DateMatch | undefined {
  const w = clean(words[i] ?? '');
  const next = clean(words[i + 1] ?? '');
  if (w in RELATIVE)
    return { date: toIsoDate(addDays(parseIsoDate(today), RELATIVE[w] ?? 0)), length: 1 };
  if (BACKLOG.has(w)) return { date: null, length: 1 };
  // A lone "-" is also a separator ("Call - Peter"), so it only counts at the end.
  if (w === '-' && i === words.length - 1) return { date: null, length: 1 };
  if (w in WEEKDAYS) return { date: nextWeekday(today, WEEKDAYS[w] ?? 1), length: 1 };
  if (i > 0 && w in SHORT_WEEKDAYS) {
    return { date: nextWeekday(today, SHORT_WEEKDAYS[w] ?? 1), length: 1 };
  }
  if (NEXT.has(w) && WEEK.has(next)) {
    return { date: toIsoDate(addWeeks(parseIsoDate(weekStartOf(today)), 1)), length: 2 };
  }
  if (w === 'in' && /^\d{1,3}$/.test(next)) {
    const unit = clean(words[i + 2] ?? '');
    const n = Number(next);
    if (DAY_UNITS.has(unit)) return { date: toIsoDate(addDays(parseIsoDate(today), n)), length: 3 };
    if (WEEK_UNITS.has(unit)) {
      return { date: toIsoDate(addWeeks(parseIsoDate(today), n)), length: 3 };
    }
  }
  const numeric = parseNumericDate(w, today);
  if (numeric) return { date: numeric, length: 1 };
  return undefined;
}

/**
 * Reads date, #tags and @list out of a quick-add text. The first date wins; further date
 * words stay in the title. Unknown #tags / @lists stay in the title as typed.
 */
export function parseQuickAdd(text: string, ctx: QuickParseContext): QuickParseResult {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const ignore = ctx.ignore ?? new Set<string>();
  const titleWords: string[] = [];
  const tokens: QuickToken[] = [];
  const tagIds: string[] = [];
  let date: IsoDate | null | undefined;
  let listId: string | undefined;

  for (let i = 0; i < words.length; i++) {
    const word = words[i] ?? '';
    const lower = clean(word);

    if (lower.startsWith('#')) {
      const tag = findByName(ctx.tags, lower.slice(1));
      const key = `tag:${lower}`;
      if (tag && !ignore.has(key)) {
        if (!tagIds.includes(tag.id)) {
          tagIds.push(tag.id);
          tokens.push({ key, kind: 'tag', raw: word, tagId: tag.id });
        }
        continue;
      }
    } else if (lower.startsWith('@')) {
      const list = findByName(ctx.lists, lower.slice(1));
      const key = `list:${lower}`;
      if (list && listId === undefined && !ignore.has(key)) {
        listId = list.id;
        tokens.push({ key, kind: 'list', raw: word, listId: list.id });
        continue;
      }
    } else if (date === undefined) {
      const match = matchDate(words, i, ctx.today);
      if (match) {
        const raw = words.slice(i, i + match.length).join(' ');
        const key = `date:${raw.toLowerCase()}`;
        if (!ignore.has(key)) {
          date = match.date;
          tokens.push({ key, kind: 'date', raw, date: match.date });
          i += match.length - 1;
          continue;
        }
      }
    }
    titleWords.push(word);
  }

  return { title: titleWords.join(' '), date, tagIds, listId, tokens };
}
