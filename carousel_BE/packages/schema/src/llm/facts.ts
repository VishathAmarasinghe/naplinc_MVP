import { z } from 'zod';

/** Facts as the model writes them; code verifies every quote and number before any fact is kept. */
export const FactsLlmSchema = z.object({
  facts: z.array(z.object({ claim: z.string(), quote: z.string(), sourceId: z.string(), paragraphId: z.string() }).strict()),
  conflicts: z.array(z.object({ factIndexes: z.array(z.number().int()), note: z.string(), preferredIndex: z.number().int() }).strict()),
  sourceRoles: z.array(z.object({ sourceId: z.string(), role: z.enum(['original', 'secondary', 'unknown']) }).strict()),
}).strict();
export type FactsLlm = z.infer<typeof FactsLlmSchema>;

/** Arguments of save_facts: new facts, and the content agent's decision where saved facts disagree. */
export const SaveFactsArgsSchema = FactsLlmSchema.extend({
  settle: z.array(z.object({
    factIds: z.array(z.string()).describe('The ids of saved facts that were reported as disagreeing.'),
    keep: z.string().nullable().describe('The id of the one to use, or null when they are about different things and may all be used.'),
    reason: z.string(),
  }).strict()).describe('Your decision about conflicts between saved facts; [] when there is none.'),
}).strict();
export type SaveFactsArgs = z.infer<typeof SaveFactsArgsSchema>;
