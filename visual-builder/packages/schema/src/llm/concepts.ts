import { z } from 'zod';
import { BLOCK_NAMES } from '../constants.ts';
import { STRATEGIES } from '../agent.ts';

/** Three concepts as the model writes them (node concepts). Code checks they differ and fixes ids. */
export const ConceptsLlmSchema = z.object({
  concepts: z.array(z.object({
    strategy: z.enum(STRATEGIES),
    idea: z.string().min(1).max(120),
    visual: z.string().min(1).max(400),
    approach: z.enum(['free', 'block']),
    block: z.enum(BLOCK_NAMES).nullable(),
    borrows: z.array(z.object({ itemId: z.string(), what: z.string() }).strict()),
    newIdea: z.string(),
    pages: z.array(z.object({ role: z.enum(['cover', 'content', 'closing']), message: z.string().min(1) }).strict()).nullable(),
  }).strict()).length(3),
}).strict();
export type ConceptsLlm = z.infer<typeof ConceptsLlmSchema>;
