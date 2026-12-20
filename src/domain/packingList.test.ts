import { describe, expect, it } from 'vitest';
import { cleanTemplateItems, defaultPackingList, withTemplate } from './packingList';

describe('packing list', () => {
  it('picks the UI language, German by default', () => {
    expect(defaultPackingList('de')).toMatchObject({ name: 'Packliste' });
    expect(defaultPackingList('de').items[0]).toBe('Reisepass / Ausweis');
    expect(defaultPackingList('en-GB').items[0]).toBe('Passport / ID');
    expect(defaultPackingList('fr')).toEqual(defaultPackingList('de'));
  });

  it('cleans template items', () => {
    expect(cleanTemplateItems([' Milch ', '', '  ', 'Brot'])).toEqual(['Milch', 'Brot']);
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
