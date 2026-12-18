import { describe, expect, it } from 'vitest';
import { effectiveDate, isOverdue } from './rollover';
import { makeTodo } from './testUtils';

const today = '2026-12-18';

describe('effectiveDate', () => {
  it('rolls open past todos over to today', () => {
    const todo = makeTodo({ date: '2026-12-15' });
    expect(effectiveDate(todo, today)).toBe(today);
    expect(isOverdue(todo, today)).toBe(true);
  });

  it('keeps done past todos on their day', () => {
    const todo = makeTodo({ date: '2026-12-15', done: true });
    expect(effectiveDate(todo, today)).toBe('2026-12-15');
    expect(isOverdue(todo, today)).toBe(false);
  });

  it('keeps today and future todos', () => {
    expect(effectiveDate(makeTodo({ date: today }), today)).toBe(today);
    expect(effectiveDate(makeTodo({ date: '2026-12-24' }), today)).toBe('2026-12-24');
  });

  it('leaves backlog todos in the backlog', () => {
    expect(effectiveDate(makeTodo({ date: null }), today)).toBeNull();
  });
});
