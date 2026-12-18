import { z } from 'zod';
import { BLOCK_NAMES } from './constants.ts';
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

export const BriefSchema = z.object({
  audience: z.string().min(1),
  coreMessage: z.string().min(1).max(140),
  angle: z.string(),
  tone: z.string(),
  format: z.enum(['single', 'carousel']),
  pages: z.number().int().min(1).max(8).optional(),
  mustInclude: z.array(z.string()),
  strategyHints: z.array(z.string()),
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

export const STRATEGIES = ['metaphor', 'example', 'data', 'contrast', 'story'] as const;
const PagePlanSchema = z.array(z.object({ role: z.enum(['cover', 'content', 'closing']), message: z.string().min(1) }).strict());

export const ConceptSchema = z.object({
  id: z.string().min(1),
  strategy: z.enum(STRATEGIES),
  idea: z.string().min(1).max(120),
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
  'squashed', 'widow', 'alignment', 'typeScale',
] as const;

export const CheckItemSchema = z.object({
  check: z.enum(CHECK_KINDS),
  severity: z.enum(['error', 'warning']),
  pageId: z.string(),
  nodeId: z.string().optional(),
  nodeName: z.string().optional(),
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
