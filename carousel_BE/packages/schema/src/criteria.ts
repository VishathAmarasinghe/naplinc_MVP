import { z } from 'zod';

/** What the scenario runner checks by code (evaluateCriterion in @vb/agent). All but `carouselMax` are about the storyline. */
export const AutoCriterionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('slideCount'), min: z.number().int().min(1), max: z.number().int().min(1) }).strict(),
  z.object({ kind: z.literal('factsMin'), n: z.number().int().min(1) }).strict(),
  /** How many sources of one kind the run ended with: `max` 0 on `web` means it must not have needed a search. */
  z.object({ kind: z.literal('sourcesOf'), source: z.enum(['notes', 'link', 'idea', 'file', 'web']), min: z.number().int().min(0).optional(), max: z.number().int().min(0).optional() }).strict(),
  z.object({ kind: z.literal('numbersSubsetOf'), values: z.array(z.string().min(1)) }).strict(),
  z.object({ kind: z.literal('wordsPresent'), texts: z.array(z.string().min(1)).min(1) }).strict(),
  z.object({ kind: z.literal('textAbsent'), text: z.string().min(1) }).strict(),
  z.object({ kind: z.literal('conflictFlagged') }).strict(),
  z.object({ kind: z.literal('costMax'), usd: z.number().min(0) }).strict(),
  z.object({ kind: z.literal('timeMax'), ms: z.number().int().min(0) }).strict(),
  /** Cost and time of the whole carousel, storyline included. */
  z.object({ kind: z.literal('carouselMax'), usd: z.number().min(0), ms: z.number().int().min(0) }).strict(),
]);
export type AutoCriterion = z.infer<typeof AutoCriterionSchema>;
