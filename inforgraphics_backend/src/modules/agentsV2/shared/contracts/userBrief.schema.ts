import { z } from "zod";
import { canvasPresetSchema } from "../../../../types/canvas";

export const userBriefSchema = z.object({
  topic: z.string().min(1),
  audience: z.string().optional(),
  tone: z.string().optional(),
  bullets: z.array(z.string()).optional(),
  canvasPreset: canvasPresetSchema.nullish(),
});

export type UserBrief = z.infer<typeof userBriefSchema>;
