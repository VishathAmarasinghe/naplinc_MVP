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

/**
 * How a look is made (docs/carousel-plan.md 3.3): `own` is invented; `template` fills a template's slides; `template_look`
 * takes a template's style and draws slides it does not have; `combined` has one design lead and others lend parts.
 */
export const LOOK_WAYS = ['own', 'template', 'template_look', 'combined'] as const;
export type LookWay = (typeof LOOK_WAYS)[number];
/** Designs that may lend parts to a look: with more, the result stops being one design. */
export const LENDERS_MAX = 2;

/** Where a look comes from: for the final review, for later edits, and for counting how often each way is chosen. */
export const SheetOriginSchema = z.object({
  way: z.enum(LOOK_WAYS),
  /** The template that gives the style, by folder name; null for the agent's own design. */
  leader: z.string().min(1).nullable(),
  /** `from`: a template's folder name. `slide`: the slide the part is on. */
  lenders: z.array(z.object({ from: z.string().min(1), slide: z.string(), part: z.string(), why: z.string() }).strict()).max(LENDERS_MAX),
  why: z.string(),
  /** The look whose cover the user wanted on these slides ("the cover of 1, the slides of 3"), redrawn to match. */
  coverFrom: z.string().min(1).optional(),
}).strict();
export type SheetOrigin = z.infer<typeof SheetOriginSchema>;

/**
 * The root of a slide filled from a template carries this name and the template's slide. Its layout was made and checked
 * with its own sizes and places, so the sheet gives it colours and fonts only.
 */
export const FILLED_PAGE = 'From template';
export const filledPageName = (slug: string, slideId: string) => `${FILLED_PAGE} ${slug}/${slideId}`;
export const isFilledPage = (page: { root: { name?: string | undefined } }): boolean => page.root.name?.startsWith(`${FILLED_PAGE} `) ?? false;

export const SheetBackgroundSchema = z.object({
  name: z.enum(BACKGROUND_NAMES), use: z.string(), layers: z.array(BackgroundLayerSchema).min(1), ink: z.enum(BACKGROUND_INKS),
}).strict();
export type SheetBackground = z.infer<typeof SheetBackgroundSchema>;

/**
 * One quiet part that runs through all slides (docs/carousel-frontend-plan.md 5.10 C): a line or a wave from edge to edge, or
 * a decoration that lies half on one slide and half on the next. It is planned once; code puts it on every slide.
 */
export const RUNNING_KINDS = ['line', 'wave', 'edge'] as const;
export type RunningKind = (typeof RUNNING_KINDS)[number];
/** The thickness of a line, the height of a wave, the width of a decoration, in px. */
export const RUNNING_SIZE = { line: [2, 40], wave: [24, 200], edge: [160, 800] } as const satisfies Record<RunningKind, readonly [number, number]>;
export const RUNNING_COLOURS = ['accent', 'accent2', 'panel', 'ink'] as const;
export const RunningSchema = z.object({
  kind: z.enum(RUNNING_KINDS),
  /** The decoration of an "edge"; '' for the others. */
  decoration: z.string(),
  color: z.enum(RUNNING_COLOURS), opacity: z.number().min(0.05).max(1),
  /** Where its middle stands. */
  y: z.number().int().min(0).max(1350), size: z.number().int().min(2).max(800),
}).strict();
export type Running = z.infer<typeof RunningSchema>;
/** The link of its copies: to the user they are one part. */
export const RUNNING_LINK = 'running';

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
  /** Missing in most looks, and in carousels made before there was one. */
  running: RunningSchema.optional(),
  closing: z.string(),
  layouts: z.array(z.object({ name: z.string().min(1), use: z.string(), sketch: z.string() }).strict()).min(SHEET_LIMITS.layoutsMin).max(SHEET_LIMITS.layoutsMax),
  /** Every slide between the cover and the closing: its layout, its background and what is drawn on it. */
  slides: z.array(z.object({ slideId: z.string().min(1), layout: z.string().min(1), background: z.enum(BACKGROUND_NAMES), visual: z.string() }).strict()),
  /** Missing in carousels made before templates. */
  origin: SheetOriginSchema.optional(),
}).strict();
export type StyleSheet = z.infer<typeof StyleSheetSchema>;
