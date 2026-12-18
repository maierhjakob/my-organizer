/** Default packing list, filled into a checklist with the "Packing list" button. */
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

/** The packing list in the UI language (German unless English). */
export function packingList(language: string): readonly string[] {
  return language.startsWith('en') ? PACKING_LIST.en : PACKING_LIST.de;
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
