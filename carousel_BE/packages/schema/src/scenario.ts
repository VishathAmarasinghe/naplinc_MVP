import { z } from 'zod';
import { AutoCriterionSchema } from './criteria.ts';

export const ScenarioSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  input: z.object({
    kind: z.enum(['notes', 'link', 'idea']), text: z.string().optional(), url: z.string().optional(),
    format: z.enum(['single', 'carousel']), pages: z.number().int().min(1).max(8).optional(),
    /** Platform slug from workspace/platforms.json (default linkedin). */
    platform: z.string().regex(/^[a-z][a-z0-9-]*$/).max(32).optional(),
  }).strict(),
  answer: z.string().optional(),
  steps: z.array(z.object({ action: z.string(), expect: z.string() }).strict()).optional(),
  passCriteria: z.array(z.string()),
  automated: z.boolean(),
  extraSources: z.array(z.object({
    kind: z.enum(['notes', 'link']), text: z.string().optional(), url: z.string().optional(), label: z.string().optional(),
  }).strict()).optional(),
  checks: z.array(AutoCriterionSchema).optional(),
  references: z.enum(['on', 'off']).optional(),
}).strict();
export type Scenario = z.infer<typeof ScenarioSchema>;
