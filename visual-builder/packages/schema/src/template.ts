import { z } from 'zod';
import { CANVAS, CONTENT_SHAPES, POST_TYPES } from './constants.ts';
import type { ElementNode, Node, Page } from './design.ts';
import { FontChoiceSchema, type DesignFonts } from './fonts.ts';
import type { Operation } from './ops.ts';
import { PaletteColorsSchema, type PaletteColors } from './palettes.ts';

/** A post template: `templates/<slug>/info.json` beside one HTML file per layout (docs/templates.md). */

const Slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'lowercase words joined with -');
const Words = z.string().min(20).max(500);

export const TEMPLATE_STYLE_TAGS = ['minimal', 'bold', 'illustrative', 'editorial', 'playful', 'hand-drawn', 'photo-led', 'data-led', 'retro'] as const;
/** What the content agent calls the shape of a post, and `data` for one that shows real amounts. */
export const TEMPLATE_CONTENT_SHAPES = [...CONTENT_SHAPES, 'data'] as const;
/** How much stands on the page: one thought, a few points, or a sheet people save. */
export const TEMPLATE_DENSITIES = ['short', 'normal', 'detailed'] as const;
export type TemplateDensity = (typeof TEMPLATE_DENSITIES)[number];

/**
 * What must be true of the words before a layout says the truth: `data`: its drawing shows amounts, so it must be drawn again
 * from real ones. `sides`: two things set against each other. `quote`: somebody said it. Code never picks such a layout by
 * itself for words that may be something else.
 */
export const TEMPLATE_NEEDS = ['data', 'sides', 'quote'] as const;

const SlideSchema = z.object({
  id: Slug,
  html: z.string().regex(/^[a-z0-9-]+\.html$/),
  /** What the slide is for, for the agent. */
  use: z.string().min(1),
  needs: z.enum(TEMPLATE_NEEDS).optional(),
  /** Its drawing is a chart that follows its numbers (a `chart` block), so nothing has to be drawn again for other ones. */
  live: z.literal(true).optional(),
  /**
   * The texts to replace, by their data-name, with the most characters each can hold. `author` marks the ones that say
   * whose post it is: the template shows Naplinc there, a post its own author.
   */
  slots: z.record(z.object({ max: z.number().int().positive(), author: z.enum(['name', 'handle']).optional() }).strict()),
}).strict();
export type TemplateSlide = z.infer<typeof SlideSchema>;

/**
 * `ready_to_publish` puts a template in the search index, `draft` and `removed` keep it out. `reindex` indexes it again
 * from scratch; the sync then sets it back to `ready_to_publish`.
 */
export const TEMPLATE_STATUSES = ['draft', 'ready_to_publish', 'reindex', 'removed'] as const;
export type TemplateStatus = (typeof TEMPLATE_STATUSES)[number];

/** Written by the sync, never by hand: what the index holds for this template. */
const IndexStateSchema = z.object({
  state: z.enum(['indexed', 'not_indexed', 'failed']), syncedAt: z.string(), problems: z.array(z.string()).optional(),
}).strict();
export type TemplateIndexState = z.infer<typeof IndexStateSchema>;

export const TemplateInfoSchema = z.object({
  /** Given by the build when missing; stays the same when the folder or the name changes. */
  id: z.string().uuid(),
  status: z.enum(TEMPLATE_STATUSES),
  index: IndexStateSchema.optional(),
  name: z.string().min(1),
  /** Templates that look alike share a family: a search returns only the best of each, so its results look different. */
  family: Slug.optional(),
  version: z.number().int().min(1),
  rights: z.enum(['own', 'licensed']),
  /** The only place this template names a colour or a font. A post made from it gets its own copy. */
  theme: z.object({
    colors: PaletteColorsSchema,
    fonts: z.object({
      heading: FontChoiceSchema, body: FontChoiceSchema, secondary: FontChoiceSchema.optional(), accent: FontChoiceSchema.optional(),
    }).strict(),
  }).strict(),
  /** Each text is embedded on its own (docs/template-embeddings.md). */
  embed: z.object({ fits: Words, style: Words, useCases: Words, feel: Words }).strict(),
  metadata: z.object({
    styleTags: z.array(z.enum(TEMPLATE_STYLE_TAGS)).min(1),
    useCaseTags: z.array(Slug).min(1),
    colorFamily: z.array(z.string()).min(1),
    colorMood: z.string().min(1),
    canRecolor: z.boolean(),
    postTypes: z.array(z.enum(POST_TYPES)).min(1),
    /** The numbers of the moodboard structures it is built on (skills/middle-types). */
    structure: z.array(z.number().int().min(1).max(42)).min(1),
  }).strict(),
  filters: z.object({
    contentShapes: z.array(z.enum(TEMPLATE_CONTENT_SHAPES)).min(1),
    /** How many points of the content it holds, over all its layouts. */
    points: z.object({ min: z.number().int().min(1), max: z.number().int().min(1) }).strict(),
    density: z.enum(TEMPLATE_DENSITIES),
    needsPhoto: z.boolean(),
    needsIllustration: z.boolean(),
  }).strict(),
  agentNotes: z.object({ avoidWhen: z.string(), keep: z.string(), watchOut: z.string().optional() }).strict(),
  /** The same look for fewer or more points; a post uses one of them. */
  layouts: z.array(SlideSchema).min(1).max(3),
}).strict();
export type TemplateInfo = z.infer<typeof TemplateInfoSchema>;

/** Whose post the sample words of a template belong to. No post of anybody else may show it. */
export const TEMPLATE_AUTHOR = { name: 'Naplinc', handle: '@naplinc' } as const;

/** Where a slide stands in a carousel, and so in its template. */
export const SLIDE_PLACES = ['start', 'middle', 'end'] as const;
export type SlidePlace = (typeof SLIDE_PLACES)[number];
export const placeAt = (index: number, total: number): SlidePlace => (index === 0 ? 'start' : index === total - 1 ? 'end' : 'middle');

/** The ground of a template's slide: its colour, and the drawings that lie behind everything on it. */
export type TemplateGround = { color: 'bg' | 'accent'; decorations: ElementNode[] };
const pxOf = (v: string | undefined) => (v === undefined ? Number.NaN : Number.parseFloat(v));
/** A drawing behind the whole slide belongs to its ground, whoever drew it; one that the user locked stays where it is. */
export function isGroundDrawing(n: Node): n is ElementNode {
  const { tag, role, style, attrs, pinned } = n as ElementNode;
  if (tag !== 'svg' || role !== 'decoration' || pinned || style?.position !== 'absolute') return false;
  return pxOf(style.width ?? attrs?.width) >= CANVAS.w * 0.95 && pxOf(style.height ?? attrs?.height) >= CANVAS.h * 0.95;
}
export function groundOf(page: Page): TemplateGround {
  const color = /accent\b/.test(page.root.style?.background ?? page.root.style?.['background-color'] ?? '') ? 'accent' : 'bg';
  return { color, decorations: (page.root.children ?? []).filter(isGroundDrawing) };
}

/** Everything a carousel takes when it takes only the look of a template. */
export type TemplateLook = {
  slug: string; name: string; colors: PaletteColors; fonts: Required<DesignFonts>;
  /** Several for the middle: they take turns. */
  grounds: Record<SlidePlace, TemplateGround[]>;
};
/** A template as the gallery shows it. */
export type GalleryTemplate = {
  slug: string; name: string; styleTags: string[]; useCaseTags: string[]; colorFamily: string[]; about: string; look: TemplateLook;
  slides: { id: string; place: SlidePlace; use: string; needs?: TemplateSlide['needs']; picture: string }[];
};

/** A post template as the gallery of this app shows it. `about` says what it is good for, `watchOut` what a user has to change before posting. */
export type PostTemplateCard = {
  slug: string; name: string; about: string; useCases: string; styleTags: string[]; density: TemplateDensity;
  points: { min: number; max: number }; watchOut: string[]; picture: string;
};
/** Slugs, best first. `ranked` is false when only the words themselves could be compared. */
export type TemplateSearch = { ranked: boolean; slugs: string[] };

// ── A template on a carousel that exists, or on pasted words ─────────────────────────────────────────────────────

/** Taking only colours, fonts and ground, or the layouts too. */
export const TEMPLATE_TAKES = ['look', 'slides'] as const;
export type TemplateTake = (typeof TEMPLATE_TAKES)[number];
/** The slide keeps its own layout and takes only the look. */
export const OWN_LAYOUT = 'own';
/** What the user decided about one slide: its layout, and the texts (by `TemplateText.id`) that are left out. */
export const SlideChoiceSchema = z.object({ layout: z.string().max(80).optional(), out: z.array(z.string().max(400)).max(60).optional() }).strict();
export type SlideChoice = z.infer<typeof SlideChoiceSchema>;
/** By the id of the slide. */
export const SlideChoicesSchema = z.record(SlideChoiceSchema);
export type SlideChoices = z.infer<typeof SlideChoicesSchema>;

/** `smaller`: longer than its place, so its letters are smaller. `extra`: the layout has no place for it, it stands below the others. `out`: it is not on the slide. */
export type TemplateText = { id: string; text: string; state: 'smaller' | 'extra' | 'out'; picture?: true };
export type TemplateSlidePlan = {
  pageId: string;
  /** The template's slide, or null when the slide keeps its own layout; `why` then says the reason. */
  layout: string | null; why?: string;
  layouts: { id: string; use: string }[];
  /** Everything that did not simply go into its place. */
  texts: TemplateText[];
  /** What is not right on the slide: cut off, overlapping. */
  problems: string[];
  notes: string[];
};
export type TemplatePlan = { version: number; ops: Operation[]; slides: TemplateSlidePlan[] };
