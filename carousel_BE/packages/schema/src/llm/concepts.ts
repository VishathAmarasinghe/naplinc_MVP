import { z } from 'zod';
import { BLOCK_NAMES, CONCEPT_COUNT, HEADLINE_MAX_CHARS, STRATEGIES } from '../constants.ts';
import { ConceptDirectionSchema } from '../agent.ts';

/** The concepts as the model writes them (node concepts, prompt v4): each with an art direction. Code checks they differ and fixes ids. */
export const ConceptsLlmSchema = z.object({
  /** Decided before the concepts: why this post does or does not need a generated picture, then the answer (vb4 P3.3; the reason comes first so the answer follows from it). Without it no concept may use one. */
  picture: z.object({ reason: z.string(), needed: z.boolean() }).strict(),
  concepts: z.array(z.object({
    strategy: z.enum(STRATEGIES),
    idea: z.string().min(1).max(120),
    headline: z.string().min(1).max(HEADLINE_MAX_CHARS),
    direction: ConceptDirectionSchema,
    approach: z.enum(['free', 'block']),
    block: z.enum(BLOCK_NAMES).nullable(),
    borrows: z.array(z.object({ itemId: z.string(), what: z.string() }).strict()),
    newIdea: z.string(),
    pages: z.array(z.object({ role: z.enum(['cover', 'content', 'closing']), message: z.string().min(1) }).strict()).nullable(),
  }).strict()).length(CONCEPT_COUNT),
}).strict();
export type ConceptsLlm = z.infer<typeof ConceptsLlmSchema>;
