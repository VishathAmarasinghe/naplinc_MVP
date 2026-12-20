import { z } from 'zod';
import {
  ARCHETYPES, BLOCK_NAMES, CONTENT_SHAPES, FOOTER_NOTE_MAX_CHARS, HEADLINE_MAX_CHARS, HOOK_MAX_CHARS, LAYOUT_PLAN_MAX_CHARS, STRATEGIES,
} from './constants.ts';
import { BackgroundLayerSchema, BlockNodeSchema, ClaimSchema, HexSchema } from './design.ts';

export const SourceSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['notes', 'link', 'idea']),
  url: z.string().url().optional(),
  title: z.string().optional(),
  publisher: z.string().optional(),
  publishedAt: z.string().optional(),
  fetchedAt: z.string().optional(),
  role: z.enum(['original', 'secondary', 'unknown']),
  label: z.string().optional(),
  paragraphs: z.array(z.object({ id: z.string().min(1), text: z.string() }).strict()),
}).strict();
export type Source = z.infer<typeof SourceSchema>;

export const HookOptionSchema = z.object({ text: z.string().min(1).max(HOOK_MAX_CHARS), basis: z.string() }).strict();
export type HookOption = z.infer<typeof HookOptionSchema>;

/** Brief v2: platform, content shape, items and three hook options (prompts v3). */
export const BriefSchema = z.object({
  platform: z.string().min(1),
  audience: z.string().min(1),
  coreMessage: z.string().min(1).max(140),
  angle: z.string(),
  tone: z.string(),
  format: z.enum(['single', 'carousel']),
  pages: z.number().int().min(1).max(8).optional(),
  contentShape: z.enum(CONTENT_SHAPES),
  /** Every item of a list, steps, comparison or framework, word for word; null otherwise. */
  items: z.array(z.string().min(1)).nullable(),
  hookOptions: z.array(HookOptionSchema).max(3),
  /** Exact numbers, times, names and short terms (not whole phrases). */
  mustInclude: z.array(z.string()),
  strategyHints: z.array(z.enum(STRATEGIES)),
  missing: z.object({ question: z.string().min(1), reason: z.string() }).strict().optional(),
  topicTags: z.array(z.string().regex(/^[a-z0-9][a-z0-9 -]*$/, 'tags are lowercase')).min(1).max(6),
}).strict();
export type Brief = z.infer<typeof BriefSchema>;

export const FactSchema = z.object({
  id: z.string().min(1),
  claim: z.string().min(1).max(200),
  quote: z.string().min(1).max(300),
  sourceId: z.string().min(1),
  paragraphId: z.string().min(1),
  numbers: z.array(z.object({ raw: z.string(), value: z.number(), unit: z.string().optional() }).strict()),
  conflictsWith: z.array(z.string()).optional(),
  approved: z.boolean(),
}).strict();
export type Fact = z.infer<typeof FactSchema>;

export { STRATEGIES } from './constants.ts';
const PagePlanSchema = z.array(z.object({ role: z.enum(['cover', 'content', 'closing']), message: z.string().min(1) }).strict());

export const StructureZoneSchema = z.object({ zone: z.string().min(1), share: z.number().min(0).max(1), holds: z.string() }).strict();
export type StructureZone = z.infer<typeof StructureZoneSchema>;

/** Concept v3: archetype, headline, structure and item treatment. */
export const ConceptSchema = z.object({
  id: z.string().min(1),
  strategy: z.enum(STRATEGIES),
  archetype: z.enum(ARCHETYPES),
  idea: z.string().min(1).max(120),
  headline: z.string().min(1).max(HEADLINE_MAX_CHARS),
  structure: z.array(StructureZoneSchema),
  itemTreatment: z.string().nullable(),
  visual: z.string().min(1).max(400),
  approach: z.enum(['free', 'block']),
  block: z.enum(BLOCK_NAMES).optional(),
  borrows: z.array(z.object({ itemId: z.string().min(1), what: z.string() }).strict()),
  newIdea: z.string(),
  pages: PagePlanSchema.optional(),
}).strict();
export type Concept = z.infer<typeof ConceptSchema>;

export const DesignDraftSchema = z.object({
  conceptId: z.string().min(1),
  approach: z.enum(['free', 'block']),
  tokens: z.record(HexSchema),
  pages: z.array(z.object({
    id: z.string().min(1), html: z.string().optional(), block: BlockNodeSchema.optional(), background: z.array(BackgroundLayerSchema),
    /** The model's zone plan with its height arithmetic; kept for fix rounds and the trace, not part of the design JSON. */
    layoutPlan: z.string().max(LAYOUT_PLAN_MAX_CHARS).optional(),
    footerNote: z.string().min(1).max(FOOTER_NOTE_MAX_CHARS).optional(),
  }).strict()),
  usedFactIds: z.array(z.string()),
  round: z.number().int().min(0),
  pagePlan: PagePlanSchema.optional(),
}).strict();
export type DesignDraft = z.infer<typeof DesignDraftSchema>;

export const LostItemSchema = z.object({
  kind: z.enum(['tag', 'attr', 'style', 'value', 'limit', 'wrapped', 'placeholder']),
  what: z.string(), where: z.string(), reason: z.string(),
}).strict();
export type LostItem = z.infer<typeof LostItemSchema>;

export const CHECK_KINDS = [
  'schema', 'sanitise', 'overflow', 'margin', 'textSize', 'overlap', 'contrast', 'claim', 'similarity', 'roundTrip', 'export', 'consistency',
  'squashed', 'widow', 'alignment', 'typeScale', 'footerClear',
  'groupOverlap', 'fill', 'largestGap', 'roleConsistency', 'typeRatio', 'wordBudget', 'mustInclude',
] as const;

export const CheckItemSchema = z.object({
  check: z.enum(CHECK_KINDS),
  severity: z.enum(['error', 'warning']),
  pageId: z.string(),
  /** The part the problem is on (the page root for page-wide problems): the chat agent and the fix step target it by id. */
  nodeId: z.string().min(1),
  nodeName: z.string(),
  message: z.string().min(1),
  measured: z.object({ px: z.number().optional(), ratio: z.number().optional(), percent: z.number().optional() }).strict().optional(),
  suggestion: z.string().optional(),
  estimated: z.boolean().optional(),
}).strict();
export type CheckItem = z.infer<typeof CheckItemSchema>;

const Score = z.number().int().min(1).max(5);
export const VisualReviewSchema = z.object({
  scores: z.object({ hierarchy: Score, balance: Score, readability: Score, onBrief: Score }).strict(),
  verdict: z.enum(['pass', 'fix']),
  fixes: z.array(z.string()).max(5),
}).strict();
export type VisualReview = z.infer<typeof VisualReviewSchema>;

export const CheckReportSchema = z.object({
  target: z.object({ draftId: z.string().optional(), designVersion: z.number().int().optional() }).strict(),
  passed: z.boolean(),
  items: z.array(CheckItemSchema),
  review: VisualReviewSchema.optional(),
  claims: z.array(ClaimSchema),
  costUsd: z.number().min(0),
}).strict();
export type CheckReport = z.infer<typeof CheckReportSchema>;

/** Claim check result (prompt claim_check, spec §7): one verdict per text written on the design. */
export const ClaimVerdictSchema = z.enum(['supported', 'framing', 'overstated', 'unsupported']);
export const ClaimCheckResultSchema = z.object({
  texts: z.array(z.object({
    partId: z.string().min(1), verdict: ClaimVerdictSchema, reason: z.string(), suggestion: z.string().optional(),
  }).strict()),
  missingItems: z.array(z.string()),
  mustIncludeMissing: z.array(z.string()),
}).strict();
export type ClaimCheckResult = z.infer<typeof ClaimCheckResultSchema>;
