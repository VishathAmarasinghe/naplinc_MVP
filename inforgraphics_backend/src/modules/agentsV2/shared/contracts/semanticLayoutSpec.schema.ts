import { z } from "zod";
import { canvasPresetSchema } from "../../../../types/canvas";
import { storyArchetypeIdSchema } from "./intentRoute.schema";

export const narrativeRoleSchema = z.enum([
  "hook",
  "proof",
  "insight",
  "closure",
]);

export const textBlockSchema = z.object({
  type: z.literal("text"),
  role: z.enum(["title", "subtitle", "body", "stat", "label", "caption"]),
  content: z.string().min(1),
  blockPurpose: z.string().optional(),
});

export const kpiBlockSchema = z.object({
  type: z.literal("kpi"),
  value: z.string().max(8),
  label: z.string().max(28),
  iconKey: z.string().optional(),
  blockPurpose: z.string().optional(),
});

export const featureBlockSchema = z.object({
  type: z.literal("feature"),
  content: z.string().min(1),
  iconKey: z.string().optional(),
  iconQuery: z.string().optional(),
  blockPurpose: z.string().optional(),
});

export const listItemBlockSchema = z.object({
  type: z.literal("list_item"),
  content: z.string().min(1),
  blockPurpose: z.string().optional(),
});

export const semanticBlockSchema = z.discriminatedUnion("type", [
  textBlockSchema,
  kpiBlockSchema,
  featureBlockSchema,
  listItemBlockSchema,
]);

export const semanticSectionSchema = z.object({
  id: z.string().min(1),
  purpose: z.string().min(1),
  narrativeRole: narrativeRoleSchema,
  rowSpanHint: z.number().int().positive(),
  blocks: z.array(semanticBlockSchema),
  notesForAgent2: z.string().optional(),
});

export const iconSemanticSchema = z.object({
  prefix: z.string().min(1),
  name: z.string().min(1),
});

export const designIntentSchema = z.object({
  paletteCategory: z.string().min(1),
  fontCategory: z.string().min(1),
  colorPresetId: z.string().optional(),
  fontComboId: z.string().optional(),
  iconTheme: z.literal("material-symbols").default("material-symbols"),
});

export const semanticLayoutSpecSchema = z.object({
  version: z.literal(2),
  archetypeId: storyArchetypeIdSchema,
  memorySentence: z.string().min(1),
  coreInsight: z.string().optional(),
  priorityOrder: z.array(z.string().min(1)).min(1),
  sections: z.array(semanticSectionSchema).min(2).max(6),
  designIntent: designIntentSchema,
  icons: z.record(iconSemanticSchema).default({}),
  meta: z.object({
    canvasPreset: canvasPresetSchema,
    routeGuidance: z.string().optional(),
    chatSummary: z.string().optional(),
  }),
});

export type SemanticBlock = z.infer<typeof semanticBlockSchema>;
export type SemanticSection = z.infer<typeof semanticSectionSchema>;
export type SemanticLayoutSpec = z.infer<typeof semanticLayoutSpecSchema>;

export type PartialSection = Partial<SemanticSection> & { id: string };

const FORBIDDEN_LAYOUT_KEYS = [
  "rowStart",
  "colStart",
  "colSpan",
  "rowSpan",
  "grid",
  "subgrid",
  "LayoutDocument",
  "children",
  "component",
];

export function assertNoForbiddenLayoutKeys(value: unknown, path = ""): string[] {
  const errors: string[] = [];
  if (value == null || typeof value !== "object") return errors;

  if (Array.isArray(value)) {
    value.forEach((item, i) => {
      errors.push(...assertNoForbiddenLayoutKeys(item, `${path}[${i}]`));
    });
    return errors;
  }

  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const fullPath = path ? `${path}.${key}` : key;
    if (FORBIDDEN_LAYOUT_KEYS.includes(key)) {
      errors.push(`Forbidden layout key "${key}" at ${fullPath}`);
    }
    errors.push(...assertNoForbiddenLayoutKeys(child, fullPath));
  }
  return errors;
}

export const finalizeSemanticSpecInputSchema = z
  .object({
    version: z.literal(2),
    archetypeId: storyArchetypeIdSchema,
    memorySentence: z.string(),
    coreInsight: z.string().optional(),
    priorityOrder: z.array(z.string()),
    sections: z.array(z.record(z.unknown())),
    designIntent: z.record(z.unknown()),
    icons: z.record(z.unknown()).optional(),
    meta: z.record(z.unknown()).optional(),
  })
  .passthrough();
