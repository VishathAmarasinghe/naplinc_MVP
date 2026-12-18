import { z } from 'zod';

/** What the vision model writes about an imported library screenshot (node library_import). */
export const LibraryDescribeLlmSchema = z.object({
  category: z.string().min(1),
  goodFor: z.array(z.string()),
  style: z.array(z.string()),
  ideas: z.array(z.string()),
  layout: z.object({
    zones: z.array(z.object({ role: z.string(), area: z.tuple([z.number(), z.number(), z.number(), z.number()]) }).strict()),
    density: z.enum(['low', 'medium', 'high']),
    colourRoles: z.array(z.string()),
  }).strict(),
}).strict();
export type LibraryDescribeLlm = z.infer<typeof LibraryDescribeLlmSchema>;
