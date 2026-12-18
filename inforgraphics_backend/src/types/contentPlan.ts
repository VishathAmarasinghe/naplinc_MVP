import { z } from "zod";

export const contentBlockKindSchema = z.enum([
  "title",
  "subtitle",
  "body",
  "bullet",
  "stat",
  "stat_label",
  "icon_label",
  "comparison_left_title",
  "comparison_right_title",
  "comparison_left_body",
  "comparison_right_body",
]);

export const contentBlockSchema = z.object({
  id: z.string(),
  kind: contentBlockKindSchema,
  text: z.string(),
  meta: z.record(z.unknown()).optional(),
});

export const contentSectionTypeSchema = z.enum([
  "hero",
  "comparison",
  "feature_grid",
  "stats",
  "footer",
  "cta",
]);

export const contentSectionSchema = z.object({
  id: z.string(),
  type: contentSectionTypeSchema,
  blocks: z.array(contentBlockSchema),
});

export const contentPlanSchema = z.object({
  schemaVersion: z.literal(1),
  title: z.string().min(1),
  sections: z.array(contentSectionSchema).min(1).max(6),
});

export type ContentBlockKind = z.infer<typeof contentBlockKindSchema>;
export type ContentBlock = z.infer<typeof contentBlockSchema>;
export type ContentSectionType = z.infer<typeof contentSectionTypeSchema>;
export type ContentSection = z.infer<typeof contentSectionSchema>;
export type ContentPlan = z.infer<typeof contentPlanSchema>;
