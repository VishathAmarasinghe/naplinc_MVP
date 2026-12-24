import { z } from 'zod';
import { FontChoiceSchema } from './fonts.ts';
import { PaletteColorsSchema } from './palettes.ts';

/** A carousel template: `templates/<id>/info.json` beside one HTML file per slide (docs/templates.md). */

const Slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'lowercase words joined with -');
const Words = z.string().min(20).max(500);

export const TEMPLATE_STYLE_TAGS = ['minimal', 'bold', 'illustrative', 'editorial', 'playful', 'hand-drawn', 'photo-led', 'data-led', 'retro'] as const;
export const TEMPLATE_CONTENT_SHAPES = ['steps', 'list', 'comparison', 'story', 'data', 'myth-vs-fact', 'single-idea', 'case-study'] as const;

const SlideSchema = z.object({
  id: Slug,
  html: z.string().regex(/^[a-z0-9-]+\.html$/),
  /** What the slide is for, for the agent. */
  use: z.string().min(1),
  /**
   * The texts to replace, by their data-name, with the most characters each can hold. `author` marks the ones that say
   * whose carousel it is: the template shows Naplinc there, a carousel its own author.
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
  /** The only place this template names a colour or a font. A carousel made from it gets its own copy. */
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
  }).strict(),
  filters: z.object({
    contentShapes: z.array(z.enum(TEMPLATE_CONTENT_SHAPES)).min(1),
    slides: z.object({ min: z.number().int().min(2), max: z.number().int().min(2) }).strict(),
    needsPhoto: z.boolean(),
    needsIllustration: z.boolean(),
  }).strict(),
  agentNotes: z.object({ avoidWhen: z.string(), keep: z.string(), watchOut: z.string().optional() }).strict(),
  slides: z.object({ start: SlideSchema, middle: z.array(SlideSchema).min(1), end: SlideSchema }).strict(),
}).strict();
export type TemplateInfo = z.infer<typeof TemplateInfoSchema>;

/** Whose carousel the sample words of a template belong to. No carousel of anybody else may show it. */
export const TEMPLATE_AUTHOR = { name: 'Naplinc', handle: '@naplinc' } as const;

export const templateSlides = (t: Pick<TemplateInfo, 'slides'>): TemplateSlide[] => [t.slides.start, ...t.slides.middle, t.slides.end];
