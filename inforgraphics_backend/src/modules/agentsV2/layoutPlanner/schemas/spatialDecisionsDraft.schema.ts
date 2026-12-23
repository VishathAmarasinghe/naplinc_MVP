import { z } from "zod";
import { scanPatternSchema, visualWeightSchema } from "./spatialBlueprint.schema";

export const nestedZoneDraftSchema = z.object({
  id: z.string().min(1),
  purpose: z.string().min(1),
  rowStart: z.number().int().min(1),
  rowSpan: z.number().int().min(1),
  blockIds: z.array(z.string()).optional(),
});

export const sectionDecisionDraftSchema = z.object({
  sectionId: z.string().min(1),
  priority: z.number().int().min(1),
  visualWeight: visualWeightSchema,
  scanBehavior: z.string().optional(),
  layoutPatternId: z.string().min(1),
  rowSpanHint: z.number().int().min(1),
  nestedZones: z.array(nestedZoneDraftSchema).optional(),
});

export const spatialDecisionsDraftSchema = z.object({
  flow: z.object({
    scanPattern: scanPatternSchema.optional(),
    steps: z.array(z.string()).optional(),
  }),
  sections: z.array(sectionDecisionDraftSchema).min(1),
});

export const finalizeSpatialBlueprintInputSchema = spatialDecisionsDraftSchema;

export type NestedZoneDraft = z.infer<typeof nestedZoneDraftSchema>;
export type SectionDecisionDraft = z.infer<typeof sectionDecisionDraftSchema>;
export type SpatialDecisionsDraft = z.infer<typeof spatialDecisionsDraftSchema>;
