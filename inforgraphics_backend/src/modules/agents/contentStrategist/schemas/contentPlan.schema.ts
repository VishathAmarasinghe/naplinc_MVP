import { z } from "zod";
import { canvasPresetSchema } from "../../../../types/canvas";
import { userBriefSchema } from "./strategistHandoff.schema";

export { userBriefSchema };

const bandSchema = z.enum(["header", "body", "footer"]);

const intentSchema = z.enum([
  "teach",
  "inform",
  "persuade",
  "compare",
  "guide",
  "analyze",
  "inspire",
]);

const designDecisionsSchema = z.object({
  palette: z.string().min(1),
  fonts: z.string().min(1),
  iconCollection: z.string().min(1),
  layoutStory: z.string().min(1),
});

export const designGuidanceSchema = z.object({
  memorySentenceRole: z.string().min(1),
  eyeFlow: z.string().min(1),
  density: z.enum(["airy", "balanced", "dense"]).optional(),
  designDecisions: designDecisionsSchema,
});

export const templateHintsSchema = z.object({
  registry: z.enum(["card", "html-diagram", "svg-diagram"]),
  infoFormat: z.string().optional(),
  diagramType: z.string().optional(),
  itemCount: z.number().int().positive().optional(),
  notes: z.string().optional(),
});

export const contentPlanSectionSchema = z.object({
  id: z.string().min(1),
  band: bandSchema,
  order: z.number().int().positive(),
  purpose: z.string().min(1),
  layoutIntent: z.string().min(12),
  content: z.record(z.unknown()),
  templateHints: templateHintsSchema.optional(),
  notesForDesigner: z.string().optional(),
});

export const contentPlanSchema = z
  .object({
    schemaVersion: z.literal(2),
    canvasPreset: canvasPresetSchema,
    title: z.string().min(1).max(120),
    thinkingTrace: z.object({
      realMessage: z.string().min(1),
      coreInsight: z.string().min(1),
      memorySentence: z.string().min(1).max(120),
      primaryIntent: intentSchema,
      secondaryIntent: intentSchema.optional(),
      assumptions: z.array(z.string()).optional(),
      storyStructure: z
        .object({
          primaryPattern: z.string().min(1),
          hybridPatterns: z.array(z.string()).optional(),
        })
        .optional(),
      cognitiveLoadNotes: z.string().optional(),
    }),
    designGuidance: designGuidanceSchema,
    designSystem: z.object({
      colorPresetId: z.string().min(1),
      colorPresetName: z.string().min(1),
      fontComboId: z.string().min(1),
      fontComboLabel: z.string().min(1),
      emotionRationale: z.string().min(1),
    }),
    sections: z.array(contentPlanSectionSchema).min(3).max(12),
    iconCollectionLock: z.object({
      prefix: z.string().min(1),
      rationale: z.string().min(1),
    }),
    enrichmentNotes: z.string().optional(),
    chatSummary: z.string().min(1).max(800),
  })
  .superRefine((data, ctx) => {
    const ids = new Set<string>();
    for (const section of data.sections) {
      if (ids.has(section.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate section id: ${section.id}`,
          path: ["sections"],
        });
      }
      ids.add(section.id);
    }

    const bands = {
      header: data.sections.filter((s) => s.band === "header").length,
      body: data.sections.filter((s) => s.band === "body").length,
      footer: data.sections.filter((s) => s.band === "footer").length,
    };

    if (bands.header < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one section with band header is required",
        path: ["sections"],
      });
    }
    if (bands.body < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one section with band body is required",
        path: ["sections"],
      });
    }
    if (bands.footer < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one section with band footer is required",
        path: ["sections"],
      });
    }
  });

export type ContentPlan = z.infer<typeof contentPlanSchema>;
export type ContentPlanSection = z.infer<typeof contentPlanSectionSchema>;

export const FORBIDDEN_CONTENT_PLAN_KEYS = [
  "colStart",
  "rowStart",
  "colSpan",
  "rowSpan",
  "subgrid",
  "LayoutDocument",
  "globalGridPlan",
  "rowSpanHint",
  "layoutPatternId",
  "archetypeId",
  "x",
  "y",
  "width",
  "height",
  "fontSize",
  "bodyHtml",
  "bodyCss",
  "templateId",
] as const;

export function assertNoForbiddenContentPlanKeys(
  value: unknown,
  path = ""
): string[] {
  const errors: string[] = [];
  if (value === null || typeof value !== "object") {
    return errors;
  }
  if (Array.isArray(value)) {
    value.forEach((item, i) => {
      errors.push(
        ...assertNoForbiddenContentPlanKeys(item, `${path}[${i}]`)
      );
    });
    return errors;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const keyPath = path ? `${path}.${key}` : key;
    if ((FORBIDDEN_CONTENT_PLAN_KEYS as readonly string[]).includes(key)) {
      errors.push(`Forbidden key "${key}" at ${keyPath}`);
    }
    if (
      key === "html" ||
      key === "css" ||
      (typeof child === "string" &&
        (child.includes("<div") || child.includes("<section")))
    ) {
      errors.push(
        `HTML/CSS markup is not allowed in ContentPlan at ${keyPath} — use layoutIntent and content fields only`
      );
    }
    errors.push(...assertNoForbiddenContentPlanKeys(child, keyPath));
  }
  return errors;
}
