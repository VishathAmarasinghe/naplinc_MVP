export const FONT_COMBO_CATEGORIES = [
  { key: 'featured', label: 'Featured' },
  { key: 'all', label: 'All Fonts' },
  { key: 'classic', label: 'Classic' },
  { key: 'modern', label: 'Modern' },
  { key: 'impactful', label: 'Impactful' },
  { key: 'playful', label: 'Playful' },
  { key: 'creative', label: 'Creative' },
  { key: 'handwritten', label: 'Handwritten' },
  { key: 'techy', label: 'Techy' },
] as const;

export type FontComboCategoryKey = (typeof FONT_COMBO_CATEGORIES)[number]['key'];
