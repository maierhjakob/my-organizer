import { describe, expect, it } from 'vitest';
import { packingList, withTemplate } from './packingList';

describe('packing list', () => {
  it('picks the UI language, German by default', () => {
    expect(packingList('de')[0]).toBe('Reisepass / Ausweis');
    expect(packingList('en-GB')[0]).toBe('Passport / ID');
    expect(packingList('fr')).toBe(packingList('de'));
  });

  it('appends only items that are not there yet', () => {
    const items = [
      { text: 'Badehose', done: true },
      { text: ' socken ', done: false },
    ];
    const result = withTemplate(items, ['Socken', 'Deo'], (text) => ({ text, done: false }));
    expect(result).toEqual([
      { text: 'Badehose', done: true },
      { text: ' socken ', done: false },
      { text: 'Deo', done: false },
    ]);
  });
});
