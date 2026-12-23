import { z } from "zod";

export const storyArchetypeIdSchema = z.enum([
  "announcement_stats",
  "feature_list",
  "syllabus_breakdown",
  "comparison_split",
]);

export type StoryArchetypeId = z.infer<typeof storyArchetypeIdSchema>;

export const sectionBlueprintSchema = z.object({
  id: z.string().min(1),
  sectionKey: z.string().min(1),
  layoutPatternId: z.string().min(1),
  rowSpanHint: z.number().int().positive(),
  narrativeRole: z.string().min(1),
  nestedStats: z.boolean().optional(),
});

export const intentRouteSchema = z.object({
  archetypeId: storyArchetypeIdSchema,
  archetypeLabel: z.string().min(1),
  primaryIntent: z.string().min(1),
  paletteCategory: z.string().min(1),
  fontCategory: z.string().min(1),
  suggestedColorPresetId: z.string().min(1),
  suggestedFontComboId: z.string().min(1),
  alternateColorPresetIds: z.array(z.string()),
  alternateFontComboIds: z.array(z.string()),
  sectionBlueprint: z.array(sectionBlueprintSchema).default([]),
  rowBudgetSum: z.number().int().positive(),
  guidance: z.string().min(1),
});

export type SectionBlueprint = z.infer<typeof sectionBlueprintSchema>;
export type IntentRoute = z.infer<typeof intentRouteSchema>;
