import { z } from 'zod';
import { BLOCK_NAMES } from './constants.ts';

/** A pass criterion the scenario runner checks by code (evaluateCriterion in @vb/agent). */
export const AutoCriterionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('conceptCount'), min: z.number().int().min(1) }).strict(),
  z.object({ kind: z.literal('distinctStrategies') }).strict(),
  z.object({ kind: z.literal('numbersSubsetOf'), values: z.array(z.string().min(1)) }).strict(),
  z.object({ kind: z.literal('blockUsed'), block: z.enum(BLOCK_NAMES) }).strict(),
  z.object({ kind: z.literal('sourceLabelIncludes'), text: z.string().min(1) }).strict(),
  z.object({ kind: z.literal('conflictFlagged') }).strict(),
  z.object({ kind: z.literal('numberAbsent'), raw: z.string().min(1) }).strict(),
  z.object({ kind: z.literal('pageCount'), n: z.number().int().min(1) }).strict(),
  z.object({ kind: z.literal('noCheckErrors') }).strict(),
  z.object({ kind: z.literal('minFontSize'), px: z.number().positive() }).strict(),
  z.object({ kind: z.literal('splitProposed') }).strict(),
  z.object({ kind: z.literal('roundTripMax'), percent: z.number().min(0) }).strict(),
  z.object({ kind: z.literal('costMax'), usd: z.number().min(0) }).strict(),
  z.object({ kind: z.literal('timeMax'), ms: z.number().int().min(0), of: z.enum(['firstConcept', 'allConcepts']) }).strict(),
  z.object({ kind: z.literal('lostIncludes'), what: z.string().min(1) }).strict(),
  z.object({ kind: z.literal('textAbsent'), text: z.string().min(1) }).strict(),
  z.object({ kind: z.literal('inventoryUnchanged') }).strict(),
  z.object({ kind: z.literal('resumedAfterRestart') }).strict(),
  z.object({ kind: z.literal('similarityOk') }).strict(),
  /** Every brief item shows on every design (most of its content words are there; designs may shorten). */
  z.object({ kind: z.literal('itemsPresent') }).strict(),
  /** The claim check of the saved design: at most this many unsupported or overstated texts, no item or mustInclude term missing. */
  z.object({ kind: z.literal('claimCheck'), maxFlagged: z.number().int().min(0) }).strict(),
]);
export type AutoCriterion = z.infer<typeof AutoCriterionSchema>;
