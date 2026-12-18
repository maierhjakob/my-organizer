import {
  addDays,
  addWeeks,
  differenceInCalendarDays,
  format,
  getISOWeek,
  parseISO,
  startOfISOWeek,
} from 'date-fns';
import type { IsoDate } from './types';

export const VISIBLE_WEEKS = 3;

export function toIsoDate(date: Date): IsoDate {
  return format(date, 'yyyy-MM-dd');
}

/** Parses "YYYY-MM-DD" as local midnight. */
export function parseIsoDate(value: IsoDate): Date {
  return parseISO(value);
}

export function todayIso(now: Date = new Date()): IsoDate {
  return toIsoDate(now);
}

export interface WeekInfo {
  /** ISO week number ("KW"). */
  weekNumber: number;
  /** Monday of the week. */
  start: IsoDate;
  /** Sunday of the week. */
  end: IsoDate;
  /** Monday..Sunday. */
  days: IsoDate[];
}

export function weekOf(day: IsoDate): WeekInfo {
  const monday = startOfISOWeek(parseIsoDate(day));
  const days = Array.from({ length: 7 }, (_, i) => toIsoDate(addDays(monday, i)));
  return {
    weekNumber: getISOWeek(monday),
    start: days[0] as IsoDate,
    end: days[6] as IsoDate,
    days,
  };
}

/**
 * Weeks shown on the board: the week containing `today` (shifted by `offset` weeks)
 * followed by `count - 1` further weeks.
 */
export function visibleWeeks(today: IsoDate, offset = 0, count = VISIBLE_WEEKS): WeekInfo[] {
  const firstMonday = addWeeks(startOfISOWeek(parseIsoDate(today)), offset);
  return Array.from({ length: count }, (_, i) => weekOf(toIsoDate(addWeeks(firstMonday, i))));
}

export function isWeekend(day: IsoDate): boolean {
  const weekday = parseIsoDate(day).getDay();
  return weekday === 0 || weekday === 6;
}

/** Monday of the ISO week containing `day`; used as the week's id. */
export function weekStartOf(day: IsoDate): IsoDate {
  return toIsoDate(startOfISOWeek(parseIsoDate(day)));
}

/** Same weekday as `day`, but in the week starting at `targetWeekStart`. */
export function sameWeekdayIn(day: IsoDate, targetWeekStart: IsoDate): IsoDate {
  const offset = differenceInCalendarDays(parseIsoDate(day), parseIsoDate(weekStartOf(day)));
  return toIsoDate(addDays(parseIsoDate(targetWeekStart), offset));
}
