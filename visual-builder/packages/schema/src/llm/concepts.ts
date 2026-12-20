import { z } from 'zod';
import { ARCHETYPES, BLOCK_NAMES, HEADLINE_MAX_CHARS, STRATEGIES } from '../constants.ts';

/** Three concepts as the model writes them (node concepts, prompt v3). Code checks they differ and fixes ids. */
export const ConceptsLlmSchema = z.object({
  concepts: z.array(z.object({
    strategy: z.enum(STRATEGIES),
    archetype: z.enum(ARCHETYPES),
    idea: z.string().min(1).max(120),
    headline: z.string().min(1).max(HEADLINE_MAX_CHARS),
    structure: z.array(z.object({ zone: z.string().min(1), share: z.number(), holds: z.string() }).strict()).min(1),
    itemTreatment: z.string().nullable(),
    visual: z.string().min(1).max(400),
    approach: z.enum(['free', 'block']),
    block: z.enum(BLOCK_NAMES).nullable(),
    borrows: z.array(z.object({ itemId: z.string(), what: z.string() }).strict()),
    newIdea: z.string(),
    pages: z.array(z.object({ role: z.enum(['cover', 'content', 'closing']), message: z.string().min(1) }).strict()).nullable(),
  }).strict()).length(3),
}).strict();
export type ConceptsLlm = z.infer<typeof ConceptsLlmSchema>;
