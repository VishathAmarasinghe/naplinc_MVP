/** Display order and labels for palette variant groups. Add keys here when extending variants. */
export const CAROUSEL_PALETTE_VARIANTS = [
  { key: 'dark', label: 'Dark', sortOrder: 0 },
  { key: 'light', label: 'Light', sortOrder: 1 },
  { key: 'vibrant', label: 'Vibrant', sortOrder: 2 },
  { key: 'pastel', label: 'Pastel', sortOrder: 3 },
  { key: 'muted', label: 'Muted', sortOrder: 4 },
] as const;

export type CarouselPaletteVariantKey =
  (typeof CAROUSEL_PALETTE_VARIANTS)[number]['key'];
