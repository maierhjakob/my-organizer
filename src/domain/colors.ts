/**
 * Colours for lists and tags: muted tones that sit well on the warm cream background.
 */
export const TAG_COLORS = [
  '#3d5a99', // slate blue
  '#46614b', // sage
  '#b7832f', // ochre
  '#2f7d7a', // teal
  '#6b5b95', // muted violet
  '#b5553c', // terracotta
  '#1d2440', // navy
  '#7c8a3e', // olive
  '#59607a', // slate
] as const;

/** Colours of the first design, mapped to the closest new tone (applied once on load). */
export const LEGACY_COLOR_MAP: Readonly<Record<string, string>> = {
  '#3b82f6': '#3d5a99',
  '#22c55e': '#46614b',
  '#f97316': '#b5553c',
  '#a855f7': '#6b5b95',
  '#ec4899': '#6b5b95',
  '#14b8a6': '#2f7d7a',
  '#eab308': '#b7832f',
  '#ef4444': '#b5553c',
  '#64748b': '#59607a',
};

/** The first palette colour not used yet (cycles when all are used). */
export function nextTagColor(used: readonly string[]): string {
  return (
    TAG_COLORS.find((c) => !used.includes(c)) ??
    TAG_COLORS[used.length % TAG_COLORS.length] ??
    '#59607a'
  );
}
