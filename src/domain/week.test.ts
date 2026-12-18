import { describe, expect, it } from 'vitest';
import { sameWeekdayIn, visibleWeeks, weekOf, weekStartOf } from './week';

describe('weekOf', () => {
  it('starts on Monday and ends on Sunday', () => {
    const w = weekOf('2026-12-18'); // Friday
    expect(w.start).toBe('2026-12-14');
    expect(w.end).toBe('2026-12-20');
    expect(w.days).toHaveLength(7);
    expect(w.weekNumber).toBe(51);
  });

  it('treats Sunday as the end of its ISO week', () => {
    expect(weekOf('2026-12-20').start).toBe('2026-12-14');
  });
});

describe('visibleWeeks', () => {
  it('shows the current week plus two', () => {
    const weeks = visibleWeeks('2026-12-18');
    expect(weeks.map((w) => w.start)).toEqual(['2026-12-14', '2026-12-21', '2026-12-28']);
    expect(weeks.map((w) => w.weekNumber)).toEqual([51, 52, 53]);
  });

  it('crosses the year boundary', () => {
    const weeks = visibleWeeks('2026-12-30');
    expect(weeks.map((w) => w.start)).toEqual(['2026-12-28', '2027-01-04', '2027-01-11']);
    expect(weeks.map((w) => w.weekNumber)).toEqual([53, 1, 2]);
  });

  it('shifts by an offset in weeks', () => {
    expect(visibleWeeks('2026-12-18', -1)[0]?.start).toBe('2026-12-07');
    expect(visibleWeeks('2026-12-18', 2)[0]?.start).toBe('2026-12-28');
  });
});

describe('weekStartOf / sameWeekdayIn', () => {
  it('finds the Monday', () => {
    expect(weekStartOf('2026-12-20')).toBe('2026-12-14');
    expect(weekStartOf('2026-12-14')).toBe('2026-12-14');
  });

  it('keeps the weekday across weeks and years', () => {
    expect(sameWeekdayIn('2026-12-23', '2026-12-28')).toBe('2026-12-30');
    expect(sameWeekdayIn('2026-12-27', '2027-01-04')).toBe('2027-01-10');
    expect(sameWeekdayIn('2026-12-23', '2026-12-07')).toBe('2026-12-09');
  });
});
