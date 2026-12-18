import { describe, expect, it } from 'vitest';
import { parseQuickAdd, type QuickParseContext } from './quickAddParse';

// Friday.
const TODAY = '2026-12-18';
const ctx: QuickParseContext = {
  today: TODAY,
  tags: [
    { id: 'tag-urgent', name: 'dringend' },
    { id: 'tag-call', name: 'Anrufe' },
    { id: 'tag-car', name: 'Auto Service' },
  ],
  lists: [
    { id: 'list-work', name: 'Arbeit' },
    { id: 'list-private', name: 'Privat' },
  ],
};
const parse = (text: string, ignore?: string[]) =>
  parseQuickAdd(text, { ...ctx, ignore: ignore && new Set(ignore) });

describe('parseQuickAdd', () => {
  it('leaves plain text alone', () => {
    expect(parse('  Milch   kaufen ')).toEqual({
      title: 'Milch kaufen',
      date: undefined,
      tagIds: [],
      listId: undefined,
      tokens: [],
    });
  });

  it.each([
    ['Zahnarzt heute', '2026-12-18'],
    ['Zahnarzt today', '2026-12-18'],
    ['Zahnarzt morgen', '2026-12-19'],
    ['Zahnarzt Morgen,', '2026-12-19'],
    ['Zahnarzt tomorrow', '2026-12-19'],
    ['Zahnarzt tmr', '2026-12-19'],
    ['Zahnarzt übermorgen', '2026-12-20'],
    ['Zahnarzt in 3 tagen', '2026-12-21'],
    ['Zahnarzt in 1 day', '2026-12-19'],
    ['Zahnarzt in 2 wochen', '2027-01-01'],
    ['Zahnarzt nächste Woche', '2026-12-21'],
    ['Zahnarzt next week', '2026-12-21'],
    ['Zahnarzt 24.12.', '2026-12-24'],
    ['Zahnarzt 24.12', '2026-12-24'],
    ['Zahnarzt 3.1.', '2027-01-03'],
    ['Zahnarzt 24.12.2027', '2027-12-24'],
    ['Zahnarzt 1.2.27', '2027-02-01'],
  ])('%s → %s', (text, date) => {
    const result = parse(text);
    expect(result.title).toBe('Zahnarzt');
    expect(result.date).toBe(date);
  });

  it.each([
    ['Report fr', '2026-12-18'],
    ['Report Freitag', '2026-12-18'],
    ['Report sa', '2026-12-19'],
    ['Report mo', '2026-12-21'],
    ['Report do', '2026-12-24'],
    ['Report thursday', '2026-12-24'],
    ['Report wed', '2026-12-23'],
  ])('weekday: %s → %s (next such day, today included)', (text, date) => {
    expect(parse(text)).toMatchObject({ title: 'Report', date });
  });

  it('does not read short weekdays as the first word', () => {
    expect(parse('do the dishes')).toMatchObject({ title: 'do the dishes', date: undefined });
    expect(parse('Montag Meeting')).toMatchObject({ title: 'Meeting', date: '2026-12-21' });
  });

  it('only matches whole words', () => {
    expect(parse('Morgenroutine üben')).toMatchObject({
      title: 'Morgenroutine üben',
      date: undefined,
    });
  });

  it('puts "irgendwann" into the backlog', () => {
    expect(parse('Steuer irgendwann')).toMatchObject({ title: 'Steuer', date: null });
    expect(parse('Steuer -')).toMatchObject({ title: 'Steuer', date: null });
    expect(parse('Call - Peter')).toMatchObject({ title: 'Call - Peter', date: undefined });
  });

  it('uses the first date; later date words stay in the title', () => {
    expect(parse('morgen Frühstück für heute planen')).toMatchObject({
      title: 'Frühstück für heute planen',
      date: '2026-12-19',
    });
  });

  it('ignores invalid dates', () => {
    expect(parse('Version 31.2.')).toMatchObject({ title: 'Version 31.2.', date: undefined });
    expect(parse('Version 1.20')).toMatchObject({ title: 'Version 1.20', date: undefined });
  });

  it('recognises #tags by name or unique prefix, case-insensitive', () => {
    const result = parse('Report #Dringend #anr #autoservice');
    expect(result.title).toBe('Report');
    expect(result.tagIds).toEqual(['tag-urgent', 'tag-call', 'tag-car']);
  });

  it('keeps unknown or ambiguous #tags in the title', () => {
    expect(parse('Report #a #neu')).toMatchObject({ title: 'Report #a #neu', tagIds: [] });
  });

  it('recognises @list', () => {
    expect(parse('Einkaufen @privat')).toMatchObject({
      title: 'Einkaufen',
      listId: 'list-private',
    });
    expect(parse('Mail an @peter')).toMatchObject({ title: 'Mail an @peter', listId: undefined });
  });

  it('parses everything together', () => {
    expect(parse('Zahnarzt anrufen morgen #anrufe @privat')).toEqual({
      title: 'Zahnarzt anrufen',
      date: '2026-12-19',
      tagIds: ['tag-call'],
      listId: 'list-private',
      tokens: [
        { key: 'date:morgen', kind: 'date', raw: 'morgen', date: '2026-12-19' },
        { key: 'tag:#anrufe', kind: 'tag', raw: '#anrufe', tagId: 'tag-call' },
        { key: 'list:@privat', kind: 'list', raw: '@privat', listId: 'list-private' },
      ],
    });
  });

  it('leaves dismissed tokens in the title', () => {
    expect(parse('Treffen mo #dringend', ['date:mo'])).toMatchObject({
      title: 'Treffen mo',
      date: undefined,
      tagIds: ['tag-urgent'],
    });
    expect(parse('Treffen nächste Woche', ['date:nächste woche'])).toMatchObject({
      title: 'Treffen nächste Woche',
      date: undefined,
    });
  });
});
