import { z } from 'zod';
import { IMAGE_ASPECTS } from '../constants.ts';

/** One image-generation prompt written from a concept's image brief (prompt image_brief, vb4 P3.3). */
export const ImageBriefLlmSchema = z.object({
  prompt: z.string().min(1),
  aspect: z.enum(IMAGE_ASPECTS),
  alt: z.string().min(1),
}).strict();
export type ImageBriefLlm = z.infer<typeof ImageBriefLlmSchema>;
