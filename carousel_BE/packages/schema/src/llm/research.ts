import { z } from 'zod';
import { RESEARCH_LIMITS } from '../team.ts';

/** One web search as the model answers it; code opens every page and looks for the quote before a finding counts. */
export const ResearchLlmSchema = z.object({
  findings: z.array(z.object({
    claim: z.string().describe('What the page says, in one sentence of at most 200 characters.'),
    quote: z.string().describe('The sentence of the page that proves it, copied character for character, at most 300 characters.'),
    url: z.string().describe('The address of that page.'),
    role: z.enum(['original', 'secondary', 'unknown']).describe('original: the page reports its own data or research; secondary: it reports what others found.'),
  }).strict()).describe(`At most ${RESEARCH_LIMITS.findings}, the strongest first; [] when nothing answers the question.`),
  missing: z.string().describe('What the question asked and no page answered; "" when all is answered.'),
}).strict();
export type ResearchLlm = z.infer<typeof ResearchLlmSchema>;
