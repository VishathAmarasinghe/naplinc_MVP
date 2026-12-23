export const PALETTES: Record<'brand' | 'warm' | 'cool' | 'mono', string[]> = {
  brand: ['$accent', '$accent2', '$accent-light', '$accent-dark'],
  warm: ['#FF8A3D', '#FFC94A', '#E4572E', '#F2A65A'],
  cool: ['#5B4BDB', '#3FA7D6', '#1F8A70', '#7C6FF0'],
  mono: ['$ink', '$ink-muted'],
};

/** The named palette, or the brand palette for a missing or unknown name. */
export function paletteFor(name: string | undefined): string[] {
  return name && Object.hasOwn(PALETTES, name) ? PALETTES[name as keyof typeof PALETTES] : PALETTES.brand;
}
