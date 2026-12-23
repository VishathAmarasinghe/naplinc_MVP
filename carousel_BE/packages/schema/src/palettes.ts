import { z } from 'zod';
import { contrastRatio, isHex, mix, type Hex } from './color.ts';
import { MIN_CONTRAST } from './constants.ts';

const Hex6 = z.custom<Hex>((v) => isHex(v), { message: 'expected a 6-digit hex colour' });

/** The few colours a person picks. Everything else a page uses is worked out from them. */
export const PaletteColorsSchema = z.object({ bg: Hex6, ink: Hex6, accent: Hex6, accent2: Hex6.optional() }).strict();
export type PaletteColors = z.infer<typeof PaletteColorsSchema>;

/** Black or white, whichever reads better on the colour. */
const textOn = (color: Hex): Hex => (contrastRatio('#FFFFFF', color) >= contrastRatio('#111111', color) ? '#FFFFFF' : '#111111');

/** The colour nearest to `want` (a share of `other` mixed into `ink`) that still reads on every background given. */
function readable(ink: Hex, other: Hex, want: number, on: Hex[]): Hex {
  for (let t = want; t > 0; t -= 0.05) {
    const c = mix(ink, other, t);
    if (on.every((b) => contrastRatio(c, b) >= MIN_CONTRAST)) return c;
  }
  return ink;
}

/** All colour tokens of a design from its 3 or 4 main colours; the same names a brand theme has. */
export function paletteTokens({ bg, ink, accent, accent2 }: PaletteColors): Record<string, Hex> {
  let panel = mix(bg, ink, 0.07);
  if (contrastRatio(ink, panel) < MIN_CONTRAST) panel = bg;
  const second = accent2 ?? mix(accent, ink, 0.35);
  const base: Record<string, Hex> = { bg, panel, ink, accent, accent2: second };
  const out: Record<string, Hex> = { ...base, 'ink-muted': readable(ink, bg, 0.3, [bg, panel]), 'on-accent': textOn(accent), 'on-accent2': textOn(second) };
  for (const [name, value] of Object.entries(base)) {
    out[`${name}-dark`] = mix(value, '#000000', 0.25);
    out[`${name}-light`] = mix(value, '#FFFFFF', 0.6);
  }
  return out;
}

/** Why the colours are hard to read, or null. */
export function paletteProblem(c: PaletteColors): string | null {
  const ratio = contrastRatio(c.ink, c.bg);
  return ratio < MIN_CONTRAST ? `text on the background has a contrast of ${ratio.toFixed(1)}:1; it needs ${MIN_CONTRAST}:1` : null;
}

export type Palette = { slug: string; group: 'dark' | 'light' | 'vibrant' | 'pastel' | 'muted'; colors: PaletteColors };
const p = (slug: string, bg: Hex, ink: Hex, accent: Hex): Palette => ({ slug, group: slug.split('-')[0] as Palette['group'], colors: { bg, ink, accent } });

/** Ready palettes, from the first carousel maker. */
export const PALETTES: Palette[] = [
  p('dark-1', '#26292C', '#D6D6D6', '#FFFFFF'),
  p('dark-2', '#1A2E47', '#FFFFFF', '#60A5FA'),
  p('dark-3', '#1A0066', '#F9FAFB', '#A78BFA'),
  p('light-1', '#FFFFFF', '#111827', '#ABBCD3'),
  p('light-2', '#F7FBFF', '#2C3E50', '#007BFF'),
  p('light-3', '#F8FAFC', '#111827', '#16A34A'),
  p('vibrant-1', '#674DA0', '#FFFFFF', '#FAC318'),
  p('vibrant-2', '#F4B94D', '#2A1E00', '#2B54B6'), // its text was white: 1.8:1
  p('vibrant-3', '#55C3B6', '#000000', '#F6DC7B'),
  p('pastel-1', '#FFEEF2', '#374151', '#EF7DA0'),
  p('pastel-2', '#EAF4FF', '#1F2937', '#8BBCFF'),
  p('pastel-3', '#FFF7E6', '#374151', '#F5C06B'),
  p('muted-1', '#254045', '#FFFFFF', '#B0C0D1'),
  p('muted-2', '#5A7B8C', '#FFFFFF', '#EEC887'),
  p('muted-3', '#004085', '#FFFFFF', '#B8DAFF'),
];
