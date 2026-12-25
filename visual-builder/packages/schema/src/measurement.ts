import { z } from 'zod';
import { HexSchema } from './design.ts';

const Box = z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }).strict();

export const MeasuredNodeSchema = z.object({
  id: z.string(),
  itemId: z.string().optional(),
  name: z.string().optional(),
  role: z.string().optional(),
  kind: z.enum(['text', 'element', 'image', 'icon', 'block', 'blockItem', 'spacer']),
  box: Box,
  clipped: z.object({ x: z.number().min(0), y: z.number().min(0) }).strict(),
  fontSizePx: z.number().optional(),
  minFontSizePx: z.number().optional(),
  /** Computed font weight (100–900). */
  fontWeight: z.number().int().optional(),
  color: HexSchema.optional(),
  bgColor: HexSchema.nullable().optional(),
  textLength: z.number().int().min(0).optional(),
  /** Text parts: rendered line count and the number of words on the last line. */
  lines: z.number().int().min(0).optional(),
  lastLineWords: z.number().int().min(0).optional(),
  /** Name of a drawn line that runs through this part's words, with nothing opaque between them. */
  lineThrough: z.string().optional(),
  /** Elements: a visible border on at least one side (a drawn outline card, even with no background). */
  bordered: z.boolean().optional(),
  /** A part drawn inside an SVG (vb4 P3.2): the svg places it, not the page's layout. */
  inSvg: z.boolean().optional(),
  /** SVG shapes that paint something (vb4 P3.2): a filled area, a closed outline, or an open stroke. */
  drawn: z.enum(['filled', 'outline', 'stroke']).optional(),
  /** Elements: padding plus border at the top and bottom, in page pixels; absent when both are 0. */
  inset: z.object({ top: z.number().min(0), bottom: z.number().min(0) }).strict().optional(),
  free: z.boolean(),
  parentId: z.string().optional(),
  decoration: z.boolean(),
}).strict();
export type MeasuredNode = z.infer<typeof MeasuredNodeSchema>;

export const PageMeasurementSchema = z.object({
  pageId: z.string(), w: z.number(), h: z.number(), nodes: z.array(MeasuredNodeSchema),
  /** Parts drawn as bare lines in place of writing, with how many lines each: grey bars in a document nobody wrote. */
  bareLines: z.array(z.object({ id: z.string(), count: z.number().int().min(1) }).strict()).optional(), fontsReady: z.boolean(),
}).strict();
export type PageMeasurement = z.infer<typeof PageMeasurementSchema>;
