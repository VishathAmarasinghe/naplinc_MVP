import { z } from 'zod';
import type { BrandKit } from './brand.ts';
import type { BrandPartKind } from './brandParts.ts';
import { FontChoiceSchema } from './fonts.ts';
import { PaletteColorsSchema } from './palettes.ts';

/**
 * The user's own brand: who they are, their company, their colours and fonts. Entered once, used in every carousel, by hand
 * and by the agents. Not to be mixed up with `BrandKit` (brand.json), the fixed defaults this program draws with.
 */

export const BRAND_NAME_MAX = 40;
export const BRAND_WEBSITE_MAX = 60;

/** Control characters, and the signs that turn the direction of writing around: they could make a name look like another one. */
const UNSEEN = /[\u0000-\u001F\u007F-\u009F\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/;
const line = (max: number) => z.string().max(400, 'too long').transform((s) => s.replace(/\s+/g, ' ').trim())
  .pipe(z.string().max(max, `at most ${max} characters`).refine((s) => !UNSEEN.test(s), 'has characters that cannot be seen'));
/** Shown as a text only, never as a link. */
const Website = z.string().max(400, 'too long').transform((s) => s.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, ''))
  .pipe(z.string().max(BRAND_WEBSITE_MAX, `at most ${BRAND_WEBSITE_MAX} characters`).refine((s) => !s || (!UNSEEN.test(s) && /^[^\s/@:<>"']+\.[^\s<>"'.]{2,}$/u.test(s.split('/')[0]!) && !/\s/.test(s)), 'not a website like example.com'));

export const BrandWordsSchema = z.object({ name: line(BRAND_NAME_MAX), handle: line(BRAND_NAME_MAX), company: line(BRAND_NAME_MAX), website: Website }).strict();
export type BrandWords = z.infer<typeof BrandWordsSchema>;
export const NO_WORDS: BrandWords = { name: '', handle: '', company: '', website: '' };

export const PICTURES = ['photo', 'logo'] as const;
export type BrandPicture = (typeof PICTURES)[number];
export const BRAND_FILE = /^(?:photo|logo)-[0-9a-f]{16}\.(?:png|jpg|webp)$/;
const PictureSchema = z.object({
  file: z.string().regex(BRAND_FILE), mime: z.string(), width: z.number().int().positive(), height: z.number().int().positive(), brightness: z.number().min(0).max(1),
}).strict();
export type BrandPictureFile = z.infer<typeof PictureSchema>;

const fontsShape = z.object({ heading: FontChoiceSchema, body: FontChoiceSchema }).strict();
/** What the user writes. `revision` goes up with every change, 0 before the first. Colours and fonts that are left out are taken away. */
export const OwnBrandInputSchema = z.object({ revision: z.number().int().min(0), words: BrandWordsSchema, colors: PaletteColorsSchema.optional(), fonts: fontsShape.optional() }).strict();
export type OwnBrandInput = z.infer<typeof OwnBrandInputSchema>;

export const FORMER_MAX = 12;
export const OwnBrandSchema = OwnBrandInputSchema.extend({
  photo: PictureSchema.optional(),
  logo: PictureSchema.optional(),
  /** What it was before, the newest first: carousels made then are still recognised. */
  former: z.array(BrandWordsSchema).max(FORMER_MAX),
}).strict();
export type OwnBrand = z.infer<typeof OwnBrandSchema>;

/** Before anything was entered: the name and handle this program draws with. */
export const firstBrand = (brand: Pick<BrandKit, 'name' | 'handle'>): OwnBrand => ({ revision: 0, words: { ...NO_WORDS, name: brand.name.slice(0, BRAND_NAME_MAX), handle: brand.handle.slice(0, BRAND_NAME_MAX) }, former: [] });

/** How the agents sign a carousel: as the person, or as the company when no person was entered. */
export const signature = ({ words }: Pick<OwnBrand, 'words'>): { name: string; handle: string } => (words.name ? { name: words.name, handle: words.handle } : { name: words.company, handle: words.website.slice(0, BRAND_NAME_MAX) });

/** Whether a part says who made the carousel, or only guides through it: such words state nothing about the subject. */
export const isBrandPart = (n: { role?: string; brand?: BrandPartKind }): boolean => n.role === 'brand' || !!n.brand;
