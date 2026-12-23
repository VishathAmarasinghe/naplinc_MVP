import { z } from 'zod';
import type { BrandKit } from './brand.ts';
import { FONT_CATALOG, type FontFamily } from './fontCatalog.ts';

/**
 * The four jobs a font can have in a carousel. A design names the font of each job once (`design.fonts`); its pages say
 * only `var(--font-heading)` and `var(--weight-heading)`, so one change restyles every page.
 */
export const FONT_ROLES = ['heading', 'secondary', 'body', 'accent'] as const;
export type FontRole = (typeof FONT_ROLES)[number];

/** Letters, digits and spaces only: the name is written into CSS. */
export const FontChoiceSchema = z.object({
  family: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9 ]{0,59}$/, 'not a font name'),
  weight: z.number().int().min(100).max(900),
}).strict();
export type FontChoice = z.infer<typeof FontChoiceSchema>;

/** Every job may be left out: heading and body then come from the brand, secondary and accent from the heading. */
export const DesignFontsSchema = z.object({
  heading: FontChoiceSchema.optional(), secondary: FontChoiceSchema.optional(),
  body: FontChoiceSchema.optional(), accent: FontChoiceSchema.optional(),
}).strict();
export type DesignFonts = z.infer<typeof DesignFontsSchema>;

/** Name of a font job in `lockedTokens`, beside the colour names. */
export const fontLock = (role: FontRole) => `font-${role}`;
export const isFontLock = (name: string) => name.startsWith('font-');

export const catalogFont = (family: string): FontFamily | undefined => FONT_CATALOG.find((f) => f.family === family);

/** Why this font cannot be used, or null. A font we do not host would silently show as another one. */
export function fontProblem(font: FontChoice): string | null {
  const known = catalogFont(font.family);
  if (!known) return `font "${font.family}" is not available`;
  if (!known.weights.includes(font.weight)) return `${font.family} has no weight ${font.weight} (it has ${known.weights.join(', ')})`;
  return null;
}

const nearest = (weights: number[], target: number) => weights.reduce((best, w) => (Math.abs(w - target) < Math.abs(best - target) ? w : best), weights[0]!);

/** The font of every job, with the fallbacks filled in. */
export function resolveFonts(fonts: DesignFonts | undefined, brand: BrandKit): Record<FontRole, FontChoice> {
  const of = (font: { family: string; weights: number[] }, target: number) => ({ family: font.family, weight: nearest(font.weights, target) });
  const heading = fonts?.heading ?? of(brand.fonts.heading, 700);
  return {
    heading,
    secondary: fonts?.secondary ?? heading,
    body: fonts?.body ?? of(brand.fonts.body, 400),
    accent: fonts?.accent ?? heading,
  };
}
