import { z } from 'zod';

/** Facts as the model writes them (node facts); code verifies every quote and number before any fact is kept. */
export const FactsLlmSchema = z.object({
  facts: z.array(z.object({ claim: z.string(), quote: z.string(), sourceId: z.string(), paragraphId: z.string() }).strict()),
  conflicts: z.array(z.object({ factIndexes: z.array(z.number().int()), note: z.string(), preferredIndex: z.number().int() }).strict()),
  sourceRoles: z.array(z.object({ sourceId: z.string(), role: z.enum(['original', 'secondary', 'unknown']) }).strict()),
}).strict();
export type FactsLlm = z.infer<typeof FactsLlmSchema>;
