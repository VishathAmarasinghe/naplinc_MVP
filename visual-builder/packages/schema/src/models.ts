import { z } from 'zod';

export const MODEL_TIERS = ['strong', 'cheap', 'vision'] as const;
export type ModelTier = (typeof MODEL_TIERS)[number];

const TierSchema = z.object({
  provider: z.literal('openai'),
  model: z.string().min(1),
  inputPerMTok: z.number().min(0),
  cachedInputPerMTok: z.number().min(0),
  outputPerMTok: z.number().min(0),
  reasoningEffort: z.enum(['low', 'medium', 'high']).optional(),
}).strict();

export const ModelsConfigSchema = z.object({
  tiers: z.object({ strong: TierSchema, cheap: TierSchema, vision: TierSchema }).strict(),
  embedding: z.object({ provider: z.literal('openai'), model: z.string().min(1), inputPerMTok: z.number().min(0) }).strict(),
  nodes: z.record(z.enum(MODEL_TIERS)),
}).strict();
export type ModelsConfig = z.infer<typeof ModelsConfigSchema>;
