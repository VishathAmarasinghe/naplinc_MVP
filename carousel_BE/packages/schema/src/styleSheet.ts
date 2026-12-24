import { z } from 'zod';
import { BackgroundLayerSchema, HexSchema } from './design.ts';
import { FontChoiceSchema } from './fonts.ts';

/**
 * The style sheet of a carousel (docs/carousel-plan.md 3.2): what every slide shares. The designer writes one per look;
 * code saves it with the concept, applies it to every slide and checks the rest. Slides are drawn from it, never from memory.
 */
export const SHEET_LIMITS = {
  /** Layouts of the slides between the cover and the closing: fewer look boring, more look like several carousels. */
  layoutsMin: 2, layoutsMax: 4,
  backgrounds: 2,
  margin: [56, 96], titleTop: [64, 240], line: [2, 12], corner: [0, 64],
  /** Lines a title may take at its size, by a rough count before anything is drawn. */
  titleLines: 4, coverLines: 5,
  /** The same layout on at most this many slides in a row. */
  layoutInARow: 2,
} as const;

/** The text jobs of a sheet and the sizes each may have, in px. */
export const SHEET_SIZES = {
  coverTitle: [80, 200], title: [56, 120], item: [34, 64], body: [32, 44], label: [30, 40], number: [72, 320],
} as const satisfies Record<string, readonly [number, number]>;
/** The footer and source lines: there for whoever looks for them, so smaller than any label. */
export const SHEET_SMALL_PX = 26;
/** The name of the group a slide's footer is. */
export const PAGE_FOOTER_NAME = 'Page footer';
export const SHEET_SIZE_NAMES = Object.keys(SHEET_SIZES) as SheetSize[];
export type SheetSize = keyof typeof SHEET_SIZES;

/** The colour of words on a background of the sheet. */
export const BACKGROUND_INKS = ['ink', 'on-accent', 'on-accent2'] as const;
/** The backgrounds of a sheet by name; a slide says which one it stands on. */
export const BACKGROUND_NAMES = ['A', 'B'] as const;
export type BackgroundName = (typeof BACKGROUND_NAMES)[number];
/** Layout names that are always there, beside the sheet's own. */
export const COVER_LAYOUT = 'cover';
export const CLOSING_LAYOUT = 'closing';

const size = (n: SheetSize) => z.number().int().min(SHEET_SIZES[n][0]).max(SHEET_SIZES[n][1]);
const within = ([lo, hi]: readonly [number, number]) => z.number().int().min(lo).max(hi);

export const SheetBackgroundSchema = z.object({
  name: z.enum(BACKGROUND_NAMES), use: z.string(), layers: z.array(BackgroundLayerSchema).min(1), ink: z.enum(BACKGROUND_INKS),
}).strict();
export type SheetBackground = z.infer<typeof SheetBackgroundSchema>;

export const StyleSheetSchema = z.object({
  version: z.literal(1),
  mood: z.string(),
  /** A theme of the brand, or `own-<concept>` for colours of its own. The colours themselves are in `tokens`. */
  theme: z.string().min(1),
  tokens: z.record(HexSchema),
  fonts: z.object({ heading: FontChoiceSchema, secondary: FontChoiceSchema, body: FontChoiceSchema, accent: FontChoiceSchema }).strict(),
  sizes: z.object({ coverTitle: size('coverTitle'), title: size('title'), item: size('item'), body: size('body'), label: size('label'), number: size('number') }).strict(),
  margin: within(SHEET_LIMITS.margin),
  /** Where the title of every slide between the cover and the closing starts. */
  title: z.object({ align: z.enum(['left', 'center']), top: within(SHEET_LIMITS.titleTop) }).strict(),
  line: within(SHEET_LIMITS.line), corner: within(SHEET_LIMITS.corner),
  drawing: z.string(), pictures: z.string(), footer: z.string(),
  backgrounds: z.array(SheetBackgroundSchema).min(1).max(SHEET_LIMITS.backgrounds),
  closing: z.string(),
  layouts: z.array(z.object({ name: z.string().min(1), use: z.string(), sketch: z.string() }).strict()).min(SHEET_LIMITS.layoutsMin).max(SHEET_LIMITS.layoutsMax),
  /** Every slide between the cover and the closing: its layout, its background and what is drawn on it. */
  slides: z.array(z.object({ slideId: z.string().min(1), layout: z.string().min(1), background: z.enum(BACKGROUND_NAMES), visual: z.string() }).strict()),
}).strict();
export type StyleSheet = z.infer<typeof StyleSheetSchema>;
