import { z } from 'zod';
import {
  ARCHETYPES, BLOCK_NAMES, COMPOSITION_FAMILIES, CONCEPT_MATERIALS, CONTENT_SHAPES, FOOTER_NOTE_MAX_CHARS, HEADLINE_MAX_CHARS, HOOK_MAX_CHARS, LAYOUT_PLAN_MAX_CHARS, POST_TYPES, BACKGROUND_KINDS, STRATEGIES,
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

/**
 * A v4 concept's art direction (vb4 P2.1): the creative director's brief to the designer. `theme` is one of the brand's
 * theme names (checked by code against brand.json, so not an enum here).
 */
export const ConceptDirectionSchema = z.object({
  family: z.enum(COMPOSITION_FAMILIES),
  theme: z.string().min(1),
  type: z.string().min(1),
  wireframe: z.string().min(1),
  boldMove: z.string().min(1),
  material: z.enum(CONCEPT_MATERIALS),
  imageBrief: z.string().nullable(),
  avoid: z.string(),
}).strict();
export type ConceptDirection = z.infer<typeof ConceptDirectionSchema>;

/**
 * Concept v4: idea, headline and an art direction. The v3 layout fields (archetype, structure, item treatment, visual)
 * are optional so concept files written before v4 still parse; new concepts carry `direction` instead.
 */
export const ConceptSchema = z.object({
  id: z.string().min(1),
  strategy: z.enum(STRATEGIES),
  idea: z.string().min(1).max(120),
  headline: z.string().min(1).max(HEADLINE_MAX_CHARS),
  direction: ConceptDirectionSchema.optional(),
  archetype: z.enum(ARCHETYPES).optional(),
  structure: z.array(StructureZoneSchema).optional(),
  itemTreatment: z.string().nullable().optional(),
  visual: z.string().min(1).max(400).optional(),
  approach: z.enum(['free', 'block']),
  block: z.enum(BLOCK_NAMES).optional(),
  borrows: z.array(z.object({ itemId: z.string().min(1), what: z.string() }).strict()),
  newIdea: z.string(),
  pages: PagePlanSchema.optional(),
  /** What the design agent decides for its directions (two-agent plan A12). */
  postType: z.enum(POST_TYPES).optional(),
  mainVisual: z.string().optional(),
  whatItExplains: z.string().optional(),
  background: z.string().optional(),
  backgroundKind: z.enum(BACKGROUND_KINDS).optional(),
  markedWords: z.string().optional(),
  /** The footer the design agent plans for this direction; it draws it itself. */
  footer: z.string().optional(),
}).strict();
export type Concept = z.infer<typeof ConceptSchema>;

export const DesignDraftSchema = z.object({
  conceptId: z.string().min(1),
  approach: z.enum(['free', 'block']),
  /** The brand theme the tokens come from (vb4 P2.3: the concept's direction picks it); the default theme when absent. */
  theme: z.string().min(1).optional(),
  tokens: z.record(HexSchema),
  pages: z.array(z.object({
    id: z.string().min(1), html: z.string().optional(), block: BlockNodeSchema.optional(), background: z.array(BackgroundLayerSchema),
    /** The model's zone plan with its height arithmetic; kept for fix rounds and the trace, not part of the design JSON. */
    layoutPlan: z.string().max(LAYOUT_PLAN_MAX_CHARS).optional(),
    footerNote: z.string().min(1).max(FOOTER_NOTE_MAX_CHARS).optional(),
    /** With a block: the headline code draws above it; the block then fills the rest of the page (the fallback). */
    headline: z.object({ text: z.string().min(1), factIds: z.array(z.string()) }).strict().optional(),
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
  'lineThrough', 'pageRepeat', 'coverItems', 'emptyRows', 'hollowPanel', 'restatesHeadline', 'repeatedLabel',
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

/**
 * A problem's id across measurements: its kind, page and part. `fill` is about the page's end, whichever part happens to
 * be lowest, so it carries no part. A fix is confirmed when the id is gone from a fresh check.
 */
export const checkId = (c: Pick<CheckItem, 'check' | 'pageId' | 'nodeId'>): string => (c.check === 'fill' ? `fill:${c.pageId}` : `${c.check}:${c.pageId}:${c.nodeId}`);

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
export type ClaimVerdict = z.infer<typeof ClaimVerdictSchema>;

/**
 * One text of the saved claim report. `by`: code decided it (numbers), the model did, or nobody (the model gave no
 * answer: it counts as unsupported until it is checked again or accepted).
 */
export const ClaimReportTextSchema = z.object({
  partId: z.string().min(1), pageId: z.string(), name: z.string(), text: z.string(), role: z.string().optional(), factIds: z.array(z.string()),
  verdict: ClaimVerdictSchema, reason: z.string(), suggestion: z.string().optional(), by: z.enum(['code', 'model', 'none']), accepted: z.boolean(),
}).strict();
export type ClaimReportText = z.infer<typeof ClaimReportTextSchema>;

/** checks/claims.json: the words of one design version, checked before export (SYSTEM-CHANGES §7). */
export const ClaimReportSchema = z.object({
  version: z.number().int(), at: z.string(),
  /** Fingerprint of the facts, items and terms it was checked against: other ones mean every text is checked again. */
  basis: z.string(),
  texts: z.array(ClaimReportTextSchema), missingItems: z.array(z.string()), mustIncludeMissing: z.array(z.string()),
}).strict();
export type ClaimReport = z.infer<typeof ClaimReportSchema>;

/** Texts that block the export: overstated or unsupported, and not accepted by the user. */
export const openClaims = (r: Pick<ClaimReport, 'texts'>): ClaimReportText[] =>
  r.texts.filter((t) => (t.verdict === 'overstated' || t.verdict === 'unsupported') && !t.accepted);
