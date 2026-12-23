import { z } from 'zod';

export const MODEL_TIERS = ['strong', 'cheap', 'vision'] as const;
export type ModelTier = (typeof MODEL_TIERS)[number];

const EffortSchema = z.enum(['low', 'medium', 'high']);

const TierSchema = z.object({
  provider: z.literal('openai'),
  model: z.string().min(1),
  inputPerMTok: z.number().min(0),
  cachedInputPerMTok: z.number().min(0),
  outputPerMTok: z.number().min(0),
  reasoningEffort: EffortSchema.optional(),
}).strict();

export const ModelsConfigSchema = z.object({
  tiers: z.object({ strong: TierSchema, cheap: TierSchema, vision: TierSchema }).strict(),
  embedding: z.object({ provider: z.literal('openai'), model: z.string().min(1), inputPerMTok: z.number().min(0) }).strict(),
  /**
   * The tier of each step, or a tier with its own reasoning effort and timeout (vb4 P1.3: long design steps need more than
   * MODEL_TIMEOUT_MS; a step with a longer timeout retries a timeout once, not twice).
   */
  nodes: z.record(z.union([
    z.enum(MODEL_TIERS),
    z.object({
      tier: z.enum(MODEL_TIERS), effort: EffortSchema.optional(), timeoutMs: z.number().int().min(1000).max(600000).optional(),
    }).strict(),
  ])),
  /**
   * Image generation (vb4 P3.3). Off unless `enabled`: the owner confirms the model id before the first paid call.
   * `usdPerImage` is the estimate checked against the cost cap before a call, and the cost when the answer carries no
   * token usage; with usage the cost comes from the token prices.
   */
  image: z.object({
    provider: z.literal('openai'), model: z.string().min(1), enabled: z.boolean(),
    quality: z.enum(['low', 'medium', 'high']),
    usdPerImage: z.number().positive(), inputPerMTok: z.number().min(0), outputPerMTok: z.number().min(0),
    timeoutMs: z.number().int().min(1000).max(600000),
  }).strict().optional(),
  /**
   * Web search for the research. `usdPerCall`: what one search costs besides its tokens; `maxCalls`: searches the model may
   * make for one question.
   */
  search: z.object({
    enabled: z.boolean(), usdPerCall: z.number().min(0), contextSize: z.enum(['low', 'medium', 'high']), maxCalls: z.number().int().min(1).max(10),
  }).strict().optional(),
  /** Date the model list and prices were checked against OpenAI's pages. */
  checkedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
}).strict();
export type ModelsConfig = z.infer<typeof ModelsConfigSchema>;
export type SearchConfig = NonNullable<ModelsConfig['search']>;
export type ImageModelConfig = NonNullable<ModelsConfig['image']>;
