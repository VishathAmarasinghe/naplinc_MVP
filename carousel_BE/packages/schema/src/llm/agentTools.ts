import { z } from 'zod';
import { IMAGE_ASPECTS } from '../constants.ts';
import { GRADIENT_SHAPES } from '../design.ts';
import { GRADIENTS } from '../gradients.ts';
import { ALTERNATES } from '../palettes.ts';
import { FADES, PATTERN_SLUGS, TEXTURE_SLUGS } from '../patterns.ts';
import { TEMPLATE_TAKES } from '../template.ts';
import { TEXT_KINDS } from '../team.ts';
import { askedField } from './edit.ts';


/** Argument schemas of the chat agent's tools (strict: no optional fields). */
export const ReadDesignArgsSchema = z.object({}).strict();
export type ReadDesignArgs = z.infer<typeof ReadDesignArgsSchema>;

export const ReadPartArgsSchema = z.object({ id: z.string().describe('Part id from the outline, e.g. "n2".') }).strict();
export type ReadPartArgs = z.infer<typeof ReadPartArgsSchema>;

export const CheckLayoutArgsSchema = z.object({ pages: z.array(z.string()).describe('Page ids to check; [] checks every page.') }).strict();
export type CheckLayoutArgs = z.infer<typeof CheckLayoutArgsSchema>;

export const ScreenshotArgsSchema = z.object({
  pageId: z.string().describe('Page id, e.g. "p1".'),
  detail: z.enum(['low', 'high']).describe('low for an overall look; high to inspect small details.'),
  hideText: z.boolean().describe('true hides all text, to judge the background and images alone.'),
}).strict();
export type ScreenshotArgs = z.infer<typeof ScreenshotArgsSchema>;

export const UndoLastVersionArgsSchema = z.object({}).strict();
export type UndoLastVersionArgs = z.infer<typeof UndoLastVersionArgsSchema>;

const hexOrNull = () => z.string().nullable().describe('A six-digit hex colour, or null to keep it.');
const fontOrNull = () => z.object({ family: z.string(), weight: z.number() }).strict().nullable();
const sizeOrNull = () => z.number().nullable();
/** A new style sheet for the finished carousel. null keeps what is there. */
export const RestyleArgsSchema = z.object({
  summary: z.string().describe('One short line for the user, e.g. "Warm colours, a serif title".'),
  asked: askedField(),
  pageId: z.string().nullable().describe('One slide that gets colours or fonts of its own; null for the whole carousel.'),
  palette: z.string().nullable().describe('A ready palette by name, or null. Not together with theme or colors.'),
  everySecond: z.enum([...ALTERNATES, 'off']).nullable().describe('Every second slide on the accent colour ("accent") or on a light tone of it ("tint"); "off" ends it; null keeps it as it is.'),
  theme: z.string().nullable().describe('A theme of the brand by name, or null. Not together with colors.'),
  colors: z.object({ bg: hexOrNull(), ink: hexOrNull(), accent: hexOrNull(), accent2: hexOrNull() }).strict().nullable().describe('Colours of its own; shades between them follow by themselves.'),
  fonts: z.object({ heading: fontOrNull(), secondary: fontOrNull(), body: fontOrNull(), accent: fontOrNull() }).strict().nullable(),
  sizes: z.object({ coverTitle: sizeOrNull(), title: sizeOrNull(), item: sizeOrNull(), body: sizeOrNull(), label: sizeOrNull(), number: sizeOrNull() }).strict().nullable().describe('In px, for every text with that job.'),
  line: z.number().nullable().describe('Line width in px.'), corner: z.number().nullable().describe('Corner radius in px.'),
}).strict();
export type RestyleArgs = z.infer<typeof RestyleArgsSchema>;

export const EditSlidesArgsSchema = z.object({
  summary: z.string().describe('One short line for the user, e.g. "Slides 3 and 5 swapped".'),
  asked: askedField(),
  changes: z.array(z.discriminatedUnion('op', [
    z.object({ op: z.literal('move'), pageId: z.string(), afterPageId: z.string().describe('The slide it comes after.') }).strict(),
    z.object({ op: z.literal('swap'), pageId: z.string(), withPageId: z.string() }).strict(),
    z.object({ op: z.literal('delete'), pageId: z.string() }).strict(),
    z.object({ op: z.literal('copy'), pageId: z.string() }).strict().describe('The copy comes right after it.'),
    z.object({ op: z.literal('empty'), afterPageId: z.string() }).strict().describe('A slide with only the background, the footer and the brand, for the user to fill. For a slide with words use draw_slide.'),
  ])),
}).strict();
export type EditSlidesArgs = z.infer<typeof EditSlidesArgsSchema>;

export const DrawSlideArgsSchema = z.object({
  pageId: z.string().nullable().describe('The slide to draw again, e.g. "p4"; null for a new slide.'),
  afterPageId: z.string().nullable().describe('For a new slide: the slide it comes after. null otherwise.'),
  wish: z.string().describe('What the user wants of this slide, in full sentences for a designer who has not read the chat: what to change, what to keep, what could be shown.'),
  words: z.object({
    job: z.enum(['step', 'point', 'comparison', 'data', 'story']), message: z.string().describe('The one thing this slide says.'),
    title: z.string(), titleFactIds: z.array(z.string()),
    texts: z.array(z.object({ text: z.string(), kind: z.enum(TEXT_KINDS), factIds: z.array(z.string()) }).strict()),
  }).strict().nullable().describe('All words of the slide. Needed for a new slide. null keeps the words that are on it. The job of the cover and the closing stays.'),
}).strict();
export type DrawSlideArgs = z.infer<typeof DrawSlideArgsSchema>;

export const WritePostTextArgsSchema = z.object({ text: z.string().describe('The whole text of the post, with line breaks.') }).strict();
export type WritePostTextArgs = z.infer<typeof WritePostTextArgsSchema>;

// ── The design tools of the editor, for the chat (docs/carousel-frontend-plan.md 5.10 B) ─────────────────────────

const summaryField = (example: string) => z.string().describe(`One short line for the user, e.g. "${example}".`);
const slidesField = (none = 'null for all slides') => z.array(z.string()).nullable().describe(`Page ids; ${none}.`);
const colourField = (what = 'A colour name of the style sheet such as "$accent", or a six-digit hex colour') => z.string().nullable().describe(`${what}; null keeps it.`);
const strengthField = () => z.number().nullable().describe('0 to 1. A pattern or texture is quiet at 0.08 to 0.2; null keeps it.');

const slugsOf = <T extends { slug: string }>(list: readonly T[]) => list.map((x) => x.slug) as [string, ...string[]];
export const BackgroundArgsSchema = z.object({
  summary: summaryField('A quiet grid behind the slides'),
  asked: askedField(),
  pageIds: slidesField(),
  color: colourField('The colour under everything: a colour name such as "$bg", or a six-digit hex colour'),
  gradient: z.object({
    name: z.enum(['none', ...slugsOf(GRADIENTS)]).nullable().describe('A ready gradient; "none" takes it away; null changes the one that is there, or makes one from from and to.'),
    from: colourField(), to: colourField(), angle: z.number().nullable().describe('Degrees; 180 runs down.'), shape: z.enum(GRADIENT_SHAPES).nullable(), strength: strengthField(),
  }).strict().nullable(),
  pattern: z.object({
    name: z.enum(['none', ...PATTERN_SLUGS]).nullable().describe('"none" takes it away; null changes the one that is there.'),
    color: colourField(), strength: strengthField(), size: z.number().nullable().describe('1 is as made, 0.25 to 5.'), angle: z.number().nullable(),
    fade: z.enum(['none', ...FADES]).nullable().describe('It is strongest there and fades out towards the rest.'),
  }).strict().nullable(),
  texture: z.object({
    name: z.enum(['none', ...TEXTURE_SLUGS]).nullable().describe('"none" takes it away; null changes the one that is there.'), color: colourField(), strength: strengthField(), size: z.number().nullable(),
  }).strict().nullable(),
  picture: z.object({
    asset: z.string().nullable().describe('The id of a picture of this carousel; "none" takes it away; null changes the one that is there.'),
    cover: colourField('The colour laid over the picture so that words can be read'), coverStrength: z.number().nullable().describe('0 to 1; 0.7 when null.'),
    focusX: z.number().nullable().describe('0 to 1: what of the picture stays in view, from the left.'), focusY: z.number().nullable(),
  }).strict().nullable(),
  onTop: z.enum(['gradient', 'pattern', 'texture', 'picture']).nullable().describe('Brings this layer over the others.'),
}).strict();
export type BackgroundArgs = z.infer<typeof BackgroundArgsSchema>;

export const PLACE_NAMES = ['top-left', 'top', 'top-right', 'left', 'middle', 'right', 'bottom-left', 'bottom', 'bottom-right'] as const;
export type PlaceName = (typeof PLACE_NAMES)[number];
export const LAYER_STEPS = ['front', 'forward', 'backward', 'back', 'behind_words'] as const;
const px = (what: string) => z.number().nullable().describe(`${what} in px, on a slide of 1080 x 1350; null leaves it.`);

export const PART_KINDS = ['decoration', 'title', 'subtitle', 'text', 'box', 'rounded', 'circle', 'line', 'arrow', 'icon', 'picture', 'emoji'] as const;
export const AddPartArgsSchema = z.object({
  summary: summaryField('A large ring in the corner'),
  kind: z.enum(PART_KINDS),
  value: z.string().nullable().describe('decoration: its name; title, subtitle, text: the words; icon: what it shows, 1 to 3 words; picture: the id of the picture; emoji: the emoji. null for shapes.'),
  pageIds: slidesField('null for all slides, as one linked part'),
  place: z.enum(PLACE_NAMES).nullable().describe('A corner, edge or the middle; in a corner or at an edge about a third of it lies off the slide. For an exact place use x and y.'),
  overEdge: z.boolean().describe('true: it stands on the right edge and goes on on the next slide, at the height of place.'),
  x: px('Left edge'), y: px('Upper edge'), width: px('Width'), height: px('Height'),
  angle: z.number().nullable().describe('Degrees, clockwise.'),
  color: colourField(), strength: z.number().nullable().describe('0 to 1; null is full.'),
  layer: z.enum(LAYER_STEPS).nullable(),
}).strict();
export type AddPartArgs = z.infer<typeof AddPartArgsSchema>;

const ids = () => z.array(z.string()).min(1).describe('Part ids from the outline.');
export const ArrangeStepSchema = z.discriminatedUnion('do', [
  z.object({ do: z.literal('place'), ids: ids(), x: px('Left edge of the part, or of all of them together,'), y: px('Upper edge') }).strict(),
  z.object({ do: z.literal('spot'), ids: ids(), place: z.enum(PLACE_NAMES), overEdge: z.boolean().describe('true: on the right edge, going on on the next slide.') }).strict(),
  z.object({ do: z.literal('size'), ids: ids(), width: px('Width'), height: px('Height') }).strict(),
  z.object({ do: z.literal('scale'), ids: ids(), by: z.number().describe('1.2 is a fifth larger, letters too.') }).strict(),
  z.object({ do: z.literal('turn'), ids: ids(), angle: z.number().describe('Degrees, clockwise.'), more: z.boolean().describe('true: so much further than now; false: to this angle.') }).strict(),
  z.object({ do: z.literal('align'), ids: ids(), edge: z.enum(['left', 'center', 'right', 'top', 'middle', 'bottom']), to: z.enum(['slide', 'each_other']) }).strict(),
  z.object({ do: z.literal('spread'), ids: ids().describe('Three or more parts of one slide.'), way: z.enum(['side_by_side', 'one_below_the_other']) }).strict(),
  z.object({ do: z.literal('layer'), ids: ids(), step: z.enum(LAYER_STEPS) }).strict(),
  z.object({ do: z.enum(['group', 'ungroup', 'hide', 'show', 'lock', 'duplicate', 'mirror', 'pair', 'back_to_place']).describe('lock: only the user can open it again. pair: a second one on the opposite side. back_to_place: undoes a shift by hand.'), ids: ids() }).strict(),
  z.object({ do: z.literal('slides'), ids: ids(), pageIds: slidesField() }).strict().describe('On which slides the part stands, as one linked part. Its own slide always keeps it.'),
  z.object({ do: z.literal('over_edge'), ids: ids(), on: z.boolean() }).strict().describe('Whether what lies off the slide goes on on the next one.'),
  z.object({ do: z.literal('fill'), ids: ids(), gradient: z.enum(slugsOf(GRADIENTS)).nullable(), pattern: z.enum(PATTERN_SLUGS).nullable(), color: colourField('The colour of the pattern'), strength: strengthField() }).strict().describe('A gradient or a pattern in a shape; both null take it away.'),
  z.object({ do: z.literal('paint'), ids: ids(), color: z.string().describe('"$accent" or a six-digit hex colour, for the whole part.') }).strict(),
  z.object({ do: z.literal('strength'), ids: ids(), strength: z.number().describe('0 to 1; 1 is full.') }).strict(),
  z.object({ do: z.literal('copy_style'), ids: ids().describe('The parts that get the look.'), from: z.string().describe('The part whose look they get, of the same kind.') }).strict(),
  z.object({ do: z.literal('picture'), ids: ids(), asset: z.string().describe('The id of the picture that takes the place of the one there.') }).strict(),
]);
export type ArrangeStep = z.infer<typeof ArrangeStepSchema>;
export const ArrangeArgsSchema = z.object({ summary: summaryField('Ring turned and behind the words'), asked: askedField(), steps: z.array(ArrangeStepSchema) }).strict();
export type ArrangeArgs = z.infer<typeof ArrangeArgsSchema>;

export const BrandArgsSchema = z.object({
  summary: summaryField('Your photo on the first and last slide'),
  asked: askedField(),
  steps: z.array(z.discriminatedUnion('do', [
    z.object({ do: z.literal('use') }).strict().describe('Their name, handle, photo and logo in the place of the ones on the slides.'),
    z.object({ do: z.literal('look'), pageIds: slidesField() }).strict().describe('Their own colours and fonts.'),
    z.object({ do: z.literal('name_line'), show: z.enum(['person', 'company', 'both', 'none']).describe('person: name and photo; company: company and logo.'), pageIds: slidesField() }).strict(),
    z.object({ do: z.literal('sign'), sign: z.enum(['swipe', 'page_number', 'like_and_comment']), on: z.boolean(), pageIds: slidesField() }).strict(),
    z.object({ do: z.literal('form'), shape: z.enum(['plain', 'round', 'soft', 'sharp']), fill: z.enum(['filled', 'outline']) }).strict().describe('The form all signs have.'),
  ])),
}).strict();
export type BrandArgs = z.infer<typeof BrandArgsSchema>;

export const UseTemplateArgsSchema = z.object({
  summary: summaryField('The look of Sunrise'),
  asked: askedField(),
  template: z.string().nullable().describe('Its name; null lists all templates.'),
  take: z.enum(TEMPLATE_TAKES).describe('look: colours, fonts, background and decoration, at once. slides: its layouts too; opens the before and after view, where the user decides.'),
  pageId: z.string().nullable().describe('Only with look: one slide; null for the whole carousel.'),
}).strict();
export type UseTemplateArgs = z.infer<typeof UseTemplateArgsSchema>;

export const MakeReadableArgsSchema = z.object({ summary: summaryField('Words that were hard to read'), asked: askedField(), pageIds: slidesField() }).strict();
export type MakeReadableArgs = z.infer<typeof MakeReadableArgsSchema>;

export const MakePictureForChatArgsSchema = z.object({
  brief: z.string().describe('What the picture shows, in full sentences: the thing or person, what happens, the place, the light, from where it is seen, and where it stays calm for words.'),
  shows: z.string().describe('The same in one short line, for people who cannot see it.'),
  aspect: z.enum(IMAGE_ASPECTS),
  pageId: z.string().nullable().describe('The slide it is for, whose colours it should suit.'),
  agreed: z.string().describe('The words of the user\'s message that say yes to the price, copied.'),
}).strict();
export type MakePictureForChatArgs = z.infer<typeof MakePictureForChatArgsSchema>;

/** Every tool the chat agent can have. The words the editor shows for them are in its lib/carousel/chat/turn.ts. */
export const CHAT_TOOLS = [
  'read_design', 'read_part', 'check_layout', 'screenshot', 'apply_edit', 'arrange', 'add_part', 'background', 'restyle', 'brand', 'use_template', 'make_readable', 'make_picture',
  'edit_slides', 'draw_slide', 'write_post_text', 'undo_last_version', 'load_skill', 'generate', 'export',
] as const;
export type ChatToolName = (typeof CHAT_TOOLS)[number];
