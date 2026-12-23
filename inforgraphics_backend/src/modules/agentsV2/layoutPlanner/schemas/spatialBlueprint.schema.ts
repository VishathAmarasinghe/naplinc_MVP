import { z } from "zod";
import { canvasPresetSchema } from "../../../../types/canvas";
import { storyArchetypeIdSchema } from "../../shared/contracts/intentRoute.schema";

export const visualWeightSchema = z.enum(["high", "medium", "low"]);
export const scanPatternSchema = z.enum(["Z", "F", "top-down"]);

export const nestedZoneSchema = z.object({
  id: z.string().min(1),
  purpose: z.string().min(1),
  rowStart: z.number().int().min(1),
  rowSpan: z.number().int().min(1),
  rowEnd: z.number().int().min(1),
  blockIds: z.array(z.string()).optional(),
});

export const spatialZoneSchema = z.object({
  sectionId: z.string().min(1),
  sectionKey: z.string().min(1),
  priority: z.number().int().min(1),
  visualWeight: visualWeightSchema,
  scanBehavior: z.string().optional(),
  layoutPatternId: z.string().min(1),
  rowStart: z.number().int().min(1),
  rowSpan: z.number().int().min(1),
  rowEnd: z.number().int().min(1),
  nestedZones: z.array(nestedZoneSchema).optional(),
});

export const spatialBlueprintSchema = z.object({
  version: z.literal(1),
  canvas: z.object({
    columns: z.literal(12),
    rows: z.literal(24),
  }),
  canvasPreset: canvasPresetSchema,
  archetypeId: storyArchetypeIdSchema,
  flow: z.object({
    direction: z.literal("vertical"),
    scanPattern: scanPatternSchema,
    steps: z.array(z.string().min(1)),
  }),
  meta: z.object({
    plannedBy: z.enum(["llm", "deterministic_fallback"]),
    rowBudgetSum: z.number().int().min(0),
    unusedRows: z.number().int().min(0).optional(),
    warnings: z.array(z.string()).optional(),
  }),
  zones: z.array(spatialZoneSchema).min(1),
});

export type NestedZone = z.infer<typeof nestedZoneSchema>;
export type SpatialZone = z.infer<typeof spatialZoneSchema>;
export type SpatialBlueprint = z.infer<typeof spatialBlueprintSchema>;

/** Alias for pipeline state compatibility */
export type LayoutBlueprint = SpatialBlueprint;

export const ALLOWED_LAYOUT_PATTERNS = [
  "hero_title_subtitle",
  "hero_title_subtitle_stats",
  "stats_row_cards",
  "features_row_icons",
  "syllabus_list",
  "comparison_two_column",
  "footer_body",
] as const;

export type AllowedLayoutPattern = (typeof ALLOWED_LAYOUT_PATTERNS)[number];
