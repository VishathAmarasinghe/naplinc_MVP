import { z } from 'zod';
import { ColorSchema } from '@vb/schema';
import { itemId, list, text } from '../common.ts';

export const CHART_ROWS_MAX = 12;
export const CHART_SERIES_MAX = 4;
export const CHART_HEIGHT = [120, 1000] as const;
/** Smaller words cannot be read on a phone. */
export const BLOCK_TEXT = [22, 48] as const;
const LARGEST = 1e12;

const amount = z.number().finite().min(-LARGEST, 'the number is too small').max(LARGEST, 'the number is too large');
export const ChartItemSchema = z.object({
  id: itemId, label: text(40),
  /** One for each series, in their order; null: no number yet. */
  values: z.array(amount.nullable()).min(1).max(CHART_SERIES_MAX),
  color: ColorSchema.optional(),
}).strict();
export const ChartSeriesSchema = z.object({ id: itemId, name: text(24), color: ColorSchema.optional() }).strict();

export const ChartDataSchema = z.object({
  series: list(ChartSeriesSchema, 1, CHART_SERIES_MAX),
  items: list(ChartItemSchema, 1, CHART_ROWS_MAX),
  unit: text(6),
  /** The unit stands in front, as in "$12". */
  before: z.literal(true).optional(),
  /** The whole that rings, progress bars, gauges and people show a share of. */
  of: z.number().positive('“Out of” must be more than zero').max(LARGEST),
  /** The largest number fills its progress bar, and the others are measured against it instead of against `of`. */
  longest: z.literal(true).optional(),
  /** The numbers on the drawing, a scale beside it, or neither. */
  show: z.enum(['values', 'scale', 'none']),
  /** false: the scale of a line begins near its lowest number. */
  zero: z.literal(false).optional(),
  /** Words in the middle of a donut. */
  middle: text(24).nullable(),
  /** false: a pie or donut without the list of its parts, for a page that names them itself. */
  names: z.literal(false).optional(),
  note: text(120).nullable(),
  /** Of the drawing, in px, without the words around it. */
  height: z.number().min(CHART_HEIGHT[0]).max(CHART_HEIGHT[1]),
  /** Of the words, in px. */
  size: z.number().min(BLOCK_TEXT[0], `at least ${BLOCK_TEXT[0]}`).max(BLOCK_TEXT[1], `at most ${BLOCK_TEXT[1]}`),
  /** How round the ends of bars are, in px. */
  corners: z.number().min(0).max(40),
  /** Of the words; the text colour of the post when left out. */
  ink: ColorSchema.optional(),
  /** What is not filled yet in rings, progress bars, gauges and people. */
  track: ColorSchema.optional(),
}).strict().superRefine((d, ctx) => {
  d.items.forEach((it, i) => {
    if (it.values.length !== d.series.length) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['items', i, 'values'], message: `needs ${d.series.length} numbers, one for each series` });
  });
});
export type ChartData = z.infer<typeof ChartDataSchema>;
