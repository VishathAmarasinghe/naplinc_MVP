import { z } from 'zod';
import { ALTERNATES } from '../palettes.ts';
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
