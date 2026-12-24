import { z } from 'zod';
import { MAX_PAGES, MIN_SLIDES } from './constants.ts';
import { AutoCriterionSchema } from './criteria.ts';
import { LookChoicesSchema } from './look.ts';

/** A test carousel: what the user gives, what a person looks at, and what code checks. */
export const ScenarioSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  input: z.object({
    kind: z.enum(['notes', 'link', 'idea']), text: z.string().optional(), url: z.string().optional(),
    slides: z.number().int().min(MIN_SLIDES).max(MAX_PAGES).optional(),
    /** Platform slug from workspace/platforms.json (default linkedin). */
    platform: z.string().regex(/^[a-z][a-z0-9-]*$/).max(32).optional(),
    research: z.enum(['auto', 'off']).optional(),
    look: LookChoicesSchema.optional(),
  }).strict(),
  /** The answer to the agent's first question. */
  answer: z.string().optional(),
  extraSources: z.array(z.object({
    kind: z.enum(['notes', 'link']), text: z.string().optional(), url: z.string().optional(), label: z.string().optional(),
  }).strict()).optional(),
  passCriteria: z.array(z.string()),
  checks: z.array(AutoCriterionSchema).optional(),
}).strict();
export type Scenario = z.infer<typeof ScenarioSchema>;
