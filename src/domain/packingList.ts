/** Fixed id of the seeded packing list template, the same on every device. */
export const PACKING_TEMPLATE_ID = 'template-packing';

const PACKING_NAME = { de: 'Packliste', en: 'Packing list' } as const;

/** Default packing list, seeded as the first checklist template (then editable). */
const PACKING_LIST: Readonly<Record<'de' | 'en', readonly string[]>> = {
  de: [
    'Reisepass / Ausweis',
    'Führerschein',
    'Tickets & Buchungsbestätigungen',
    'Geldbörse & Bankkarten',
    'E-Card / Versicherungskarte',
    'Handy & Ladekabel',
    'Powerbank',
    'Kopfhörer',
    'Reiseadapter',
    'Unterwäsche',
    'Socken',
    'T-Shirts',
    'Hosen',
    'Pullover',
    'Jacke',
    'Schlafsachen',
    'Schuhe',
    'Badesachen',
    'Zahnbürste & Zahnpasta',
    'Duschgel & Shampoo',
    'Deo',
    'Sonnencreme',
    'Sonnenbrille',
    'Medikamente & Reiseapotheke',
    'Buch / E-Reader',
    'Pflanzen gießen',
    'Müll rausbringen',
    'Fenster zu, Herd aus',
  ],
  en: [
    'Passport / ID',
    'Driving licence',
    'Tickets & booking confirmations',
    'Wallet & cards',
    'Health insurance card',
    'Phone & charger',
    'Power bank',
    'Headphones',
    'Travel adapter',
    'Underwear',
    'Socks',
    'T-shirts',
    'Trousers',
    'Jumper',
    'Jacket',
    'Pyjamas',
    'Shoes',
    'Swimwear',
    'Toothbrush & toothpaste',
    'Shower gel & shampoo',
    'Deodorant',
    'Sunscreen',
    'Sunglasses',
    'Medicine & first-aid kit',
    'Book / e-reader',
    'Water the plants',
    'Take out the rubbish',
    'Windows shut, stove off',
  ],
};

/** The default packing list (name and items) in the UI language, German unless English. */
export function defaultPackingList(language: string): { name: string; items: readonly string[] } {
  const lang = language.startsWith('en') ? 'en' : 'de';
  return { name: PACKING_NAME[lang], items: PACKING_LIST[lang] };
}

/** Trims template items and drops empty ones. */
export function cleanTemplateItems(items: readonly string[]): string[] {
  return items.map((item) => item.trim()).filter(Boolean);
}

/** Appends the template items that are not on the checklist yet (case-insensitive). */
export function withTemplate<T extends { text: string }>(
  items: readonly T[],
  template: readonly string[],
  makeItem: (text: string) => T,
): T[] {
  const present = new Set(items.map((item) => item.text.trim().toLowerCase()));
  const added = template.filter((text) => !present.has(text.toLowerCase())).map(makeItem);
  return [...items, ...added];
}
