import { readFileSync } from 'fs';
import path from 'path';
import { parse } from 'yaml';
import { z } from 'zod';

/** Every AI call of the app has a name here and an entry in config/models.yaml. */
export const MODEL_STEPS = [
  'post_brief',
  'post_writer',
  'quality_review',
  'quality_remediate',
  'ghostwriter_question',
  'ghostwriter_context',
  'ghostwriter_summary',
  'ghostwriter_draft',
  'ideation_conversation_summary',
  'ideation_turn_state',
  'ideation_reply',
  'ideation_developed_summary',
  'ideation_draft',
  'plan_autonomous_small',
  'plan_autonomous_large',
  'plan_document_intelligence',
  'plan_router',
  'plan_strategy',
  'plan_content',
  'plan_edit_chat',
  'chunk_summary',
  'section_summary',
  'document_summary',
  'format_decision',
  'repurpose_file_analyst',
  'repurpose_chat',
  'repurpose_merge',
] as const;
export type ModelStep = (typeof MODEL_STEPS)[number];

const tierSchema = z
  .object({
    model: z.string().min(1),
    effort: z.enum(['low', 'medium', 'high']).optional(),
    timeoutMs: z.number().int().min(1000).max(600_000),
    maxRetries: z.number().int().min(0).max(10),
  })
  .strict();
const stepSchema = z.union([
  z.string(),
  tierSchema.omit({ model: true }).partial().extend({ tier: z.string() }).strict(),
]);

const fileSchema = z
  .object({
    tiers: z.record(tierSchema),
    steps: z.object(
      Object.fromEntries(MODEL_STEPS.map((step) => [step, stepSchema])) as Record<ModelStep, typeof stepSchema>
    ).strict(),
    embedding: z.object({ model: z.string().min(1), version: z.string().min(1) }).strict(),
    tokenizer: z.object({ model: z.string().min(1) }).strict(),
  })
  .strict();

export type StepModel = z.infer<typeof tierSchema>;
export type ModelsConfig = {
  steps: Record<ModelStep, StepModel>;
  embedding: { model: string; version: string };
  tokenizer: { model: string };
};

export function parseModelsConfig(yaml: string): ModelsConfig {
  const result = fileSchema.safeParse(parse(yaml));
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.') || 'file'}: ${i.message}`);
    throw new Error(`config/models.yaml is not valid. ${issues.join('; ')}`);
  }
  const { tiers, steps, embedding, tokenizer } = result.data;
  const resolved = {} as Record<ModelStep, StepModel>;
  for (const step of MODEL_STEPS) {
    const entry = steps[step];
    const { tier: name, ...own } = typeof entry === 'string' ? { tier: entry } : entry;
    const tier = Object.prototype.hasOwnProperty.call(tiers, name) ? tiers[name] : undefined;
    if (!tier) throw new Error(`config/models.yaml is not valid. steps.${step}: there is no tier "${name}"`);
    resolved[step] = { ...tier, ...own };
  }
  return { steps: resolved, embedding, tokenizer };
}

// The same path from src/shared/config and from dist/shared/config.
export const models = parseModelsConfig(readFileSync(path.join(__dirname, '../../../config/models.yaml'), 'utf8'));
