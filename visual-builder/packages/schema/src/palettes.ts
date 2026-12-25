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

export const PALETTE_GROUPS = ['dark', 'light', 'vibrant', 'pastel', 'muted', 'earth', 'neon', 'mono', 'trending'] as const;
export type PaletteGroup = (typeof PALETTE_GROUPS)[number];
export type Palette = { slug: string; group: PaletteGroup; colors: PaletteColors };
const p = (slug: string, bg: Hex, ink: Hex, accent: Hex, accent2?: Hex): Palette => ({ slug, group: slug.split('-')[0] as PaletteGroup, colors: { bg, ink, accent, ...(accent2 ? { accent2 } : {}) } });

/** Ready palettes, from the first carousel maker. The design agent reads this list; the editor offers `ALL_PALETTES`. */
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

/** What the editor offers: the ones above and more, in nine groups. */
export const ALL_PALETTES: Palette[] = [
  ...PALETTES,
  p('dark-4', '#0B1220', '#E6EDF7', '#F5B841', '#4FB3BF'),
  p('dark-5', '#101418', '#F2F5F7', '#35D0A5', '#F27D52'),
  p('dark-6', '#2A1430', '#FBEFFB', '#FF8FB1', '#F9C97C'),
  p('dark-7', '#0F2A24', '#EAF5EF', '#E9C46A', '#7FC8A9'),
  p('light-4', '#FFFDF7', '#1F2430', '#D9482B', '#1F6F78'),
  p('light-5', '#F4F6F8', '#17212B', '#5B3FD6', '#C2571A'),
  p('light-6', '#FFFFFF', '#0E2A47', '#0B7A75', '#B4470F'),
  p('light-7', '#FBF7F2', '#2B2118', '#8C3B2E', '#3F6B4F'),
  p('vibrant-4', '#1E3FE0', '#FFFFFF', '#FFD23F', '#FF9EC4'),
  p('vibrant-5', '#D92B4B', '#FFFFFF', '#FFE066', '#FFD0DA'),
  p('vibrant-6', '#FFD83D', '#1B1B1B', '#C2185B', '#1746C7'),
  p('vibrant-7', '#0A7D5A', '#FFFFFF', '#FFC857', '#BDF2D5'),
  p('pastel-4', '#F1EAFF', '#33264D', '#7D55C7', '#C2557A'),
  p('pastel-5', '#E6F6EE', '#1E3B2F', '#2E8B62', '#C06A3A'),
  p('pastel-6', '#FFE9DC', '#4A2A1C', '#C8553D', '#2F7F86'),
  p('pastel-7', '#E3F3F6', '#17353D', '#1F7F92', '#B4527A'),
  p('muted-4', '#E9E6E1', '#33312E', '#7A5C4A', '#4E6A72'),
  p('muted-5', '#3E4A56', '#F3F1EC', '#D8B48A', '#A9C1C9'),
  p('muted-6', '#DDE3E0', '#26332F', '#4F6F64', '#8A5B4F'),
  p('muted-7', '#4B3F4F', '#F6F0F2', '#D9A5B3', '#C9C08E'),
  p('earth-1', '#F3EADB', '#3B2A1E', '#A4552F', '#5F7142'),
  p('earth-2', '#3A2A20', '#F6EBDD', '#E0A458', '#A8B77B'),
  p('earth-3', '#E6E3D1', '#2E3322', '#5F7032', '#A2542C'),
  p('earth-4', '#2F3B2C', '#F2EFDF', '#D9A441', '#B8C7A0'),
  p('earth-5', '#C96F4A', '#1F0F08', '#FFE8C7', '#3B1E12'),
  p('earth-6', '#EFE0CE', '#40261A', '#8A4B2A', '#2F6664'),
  p('neon-1', '#0A0A0F', '#F5F7FF', '#39FF88', '#FF3DCB'),
  p('neon-2', '#0D0221', '#F4EFFF', '#FF2E93', '#22E6FF'),
  p('neon-3', '#101010', '#FFFFFF', '#E8FF1F', '#8C7BFF'),
  p('neon-4', '#031926', '#E8FBFF', '#00F0FF', '#FFB800'),
  p('neon-5', '#E8FF1F', '#111111', '#6A00F4', '#D1005B'),
  p('neon-6', '#160B2E', '#F7F2FF', '#B388FF', '#5CFFC9'),
  p('mono-1', '#EAF1FF', '#0B2A66', '#2B62D9', '#5C86E0'),
  p('mono-2', '#0B2A66', '#EAF1FF', '#8FB4FF', '#C9DBFF'),
  p('mono-3', '#EAF7F0', '#0E3B27', '#23804F', '#4D9E73'),
  p('mono-4', '#FDECEF', '#5A0F22', '#C22A4B', '#D9637D'),
  p('mono-5', '#F4F4F5', '#18181B', '#52525B', '#8A8A93'),
  p('mono-6', '#18181B', '#F4F4F5', '#D4D4D8', '#A1A1AA'),
  p('mono-7', '#F3EDFF', '#2E1065', '#6D3BD1', '#9670E0'),
  p('trending-1', '#F6F1E7', '#14342B', '#E4572E', '#14746F'),
  p('trending-2', '#14342B', '#F6F1E7', '#F2C14E', '#F2A48B'),
  p('trending-3', '#FFF4EC', '#3D1F47', '#D1495B', '#6A4C93'),
  p('trending-4', '#5B2333', '#FFF1E6', '#F7B267', '#F3C6CF'),
  p('trending-5', '#DCEBFF', '#101A3A', '#E0431B', '#3454D1'),
  p('trending-6', '#1C1B3A', '#FFF6E5', '#FF9F6B', '#9AD4D6'),
];

/** The colour nearest to `color` that reads on `on`: made darker or lighter step by step, so that it stays the same colour as far as it can. */
export function nearestReadable(color: Hex, on: Hex): Hex {
  if (contrastRatio(color, on) >= MIN_CONTRAST) return color;
  for (let t = 0.02; t <= 1; t += 0.02) {
    const found = [mix(color, '#000000', t), mix(color, '#FFFFFF', t)].filter((c) => contrastRatio(c, on) >= MIN_CONTRAST);
    if (found.length) return found.reduce((a, b) => (contrastRatio(a, on) <= contrastRatio(b, on) ? a : b));
  }
  return textOn(on);
}

/** How every second slide can look: on the accent colour, or on a second background made of the background and the accent. */
export const ALTERNATES = ['accent', 'tint'] as const;
export type Alternate = (typeof ALTERNATES)[number];
export function alternateTokens(t: Record<string, Hex>, kind: Alternate): Record<string, Hex> {
  const { bg, ink, accent } = t as Record<'bg' | 'ink' | 'accent', Hex>;
  if (kind === 'accent') {
    const on = t['on-accent'] ?? textOn(accent);
    // What was the accent would vanish on itself: the old background or text takes its place, whichever shows better.
    const [a, b] = [bg, ink].sort((x, y) => contrastRatio(y, accent) - contrastRatio(x, accent)) as [Hex, Hex];
    return { ...t, ...paletteTokens({ bg: accent, ink: on, accent: a, accent2: contrastRatio(b, accent) >= 1.6 ? b : a }) };
  }
  // Away from the text when the accent would come too near to it.
  const away = mix(bg, contrastRatio('#FFFFFF', ink) > contrastRatio('#000000', ink) ? '#FFFFFF' : '#000000', 0.18);
  const tint = [0.22, 0.16, 0.1].map((share) => mix(bg, accent, share)).find((c) => contrastRatio(ink, c) >= MIN_CONTRAST + 0.1) ?? away;
  return { ...t, ...paletteTokens({ bg: tint, ink, accent, ...(t.accent2 ? { accent2: t.accent2 } : {}) }) };
}
