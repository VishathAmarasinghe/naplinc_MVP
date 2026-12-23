import { z } from "zod";
import { canvasPresetSchema } from "../../../../types/canvas";

export const userBriefSchema = z.object({
  topic: z.string().min(1),
  audience: z.string().optional(),
  tone: z.string().optional(),
  bullets: z.array(z.string()).optional(),
  canvasPreset: canvasPresetSchema.nullish(),
});

const prioritySchema = z.enum(["L1", "L2", "L3"]);
const intentSchema = z.enum([
  "teach",
  "inform",
  "persuade",
  "compare",
  "guide",
  "analyze",
  "inspire",
]);
const spacingDensitySchema = z.enum(["airy", "balanced", "compact"]);
const textRoleSchema = z.enum([
  "title",
  "subtitle",
  "body",
  "stat",
  "label",
  "caption",
]);

const typographyHintsSchema = z
  .object({
    textAlign: z.enum(["left", "center", "right", "justified"]).optional(),
    textTransform: z.enum(["none", "capitalize", "uppercase", "lowercase"]).optional(),
    fontWeight: z.number().optional(),
    italic: z.boolean().optional(),
  })
  .passthrough();

const designDecisionsSchema = z.object({
  palette: z.string().min(1),
  fonts: z.string().min(1),
  iconCollection: z.string().min(1),
  layoutStory: z.string().min(1),
});

export const compilerGuidanceSchema = z.object({
  memorySentenceRole: z.string().min(1),
  eyeFlow: z.string().min(1),
  designDecisions: designDecisionsSchema,
});

const iconSemanticSchema = z.object({
  prefix: z.string().min(1),
  name: z.string().min(1),
});

const blockContentSchema = z.union([
  z.string(),
  z.object({
    value: z.string().max(8),
    label: z.string().max(28),
  }),
]);

const blockSchema = z.object({
  blockId: z.string().min(1),
  blockType: z.string().min(1),
  priority: prioritySchema.optional(),
  textRole: textRoleSchema.optional(),
  content: blockContentSchema,
  blockPurpose: z.string().min(1),
  supportsMemorySentence: z.boolean().optional(),
  typographyHints: typographyHintsSchema.optional(),
  iconSemantic: iconSemanticSchema.optional(),
  cardVariantHint: z
    .enum(["elevated", "gradient", "outline", "flat", "glass"])
    .optional(),
  notesForAgent2: z.string().optional(),
});

const sectionSchema: z.ZodTypeAny = z.lazy(() =>
  z.object({
    id: z.string().min(1),
    sectionKey: z.string().min(1),
    sectionType: z.string().optional(),
    layoutPatternId: z.string().min(1),
    narrativeRole: z.string().min(1),
    sectionPurpose: z.string().min(1),
    rowBudgetRationale: z.string().min(1),
    rowSpanHint: z.number().int().min(1).max(24),
    priority: prioritySchema.optional(),
    notesForAgent2: z.string().min(1),
    blocks: z.array(blockSchema),
    nestedSections: z.array(sectionSchema).optional(),
  })
);

export type StrategistSection = z.infer<typeof sectionSchema>;

export const strategistHandoffSchema = z
  .object({
    schemaVersion: z.literal(1),
    thinkingTrace: z.object({
      realMessage: z.string().min(1),
      coreInsight: z.string().min(1),
      memorySentence: z.string().min(1).max(120),
      memorySentenceRole: z.string().min(1).optional(),
      eyeFlow: z.string().min(1).optional(),
      primaryIntent: intentSchema,
      secondaryIntent: intentSchema.optional(),
      assumptions: z.array(z.string()).optional(),
      storyStructure: z.object({
        primaryPattern: z.string().min(1),
        archetypeId: z
          .enum([
            "announcement_stats",
            "feature_list",
            "syllabus_breakdown",
            "comparison_split",
          ])
          .optional(),
        hybridPatterns: z.array(z.string()).optional(),
      }),
      cognitiveLoadNotes: z.string().optional(),
      designDecisions: designDecisionsSchema.optional(),
    }),
    compilerGuidance: compilerGuidanceSchema,
    canvasPreset: canvasPresetSchema,
    title: z.string().min(1).max(120),
    designSystem: z.object({
      colorPresetId: z.string().min(1),
      colorPresetName: z.string().min(1),
      fontComboId: z.string().min(1),
      fontComboLabel: z.string().min(1),
      emotionRationale: z.string().min(1),
    }),
    globalGridPlan: z.object({
      columns: z.literal(12),
      rows: z.literal(24),
      gutter: z.number().int().positive().default(24),
      safeArea: z.object({
        top: z.number(),
        right: z.number(),
        bottom: z.number(),
        left: z.number(),
      }),
      rowBudgetSum: z.number().int().max(24),
      spacingDensity: spacingDensitySchema,
    }),
    narrativeFlow: z
      .array(
        z.object({
          order: z.number().int().positive(),
          role: z.string().min(1),
          sectionId: z.string().min(1),
        })
      )
      .min(1),
    sections: z.array(sectionSchema).min(2).max(6),
    iconCollectionLock: z.object({
      prefix: z.string().min(1),
      rationale: z.string().min(1),
    }),
    chatSummary: z.string().min(1).max(800),
  })
  .superRefine((data, ctx) => {
    const topRowSum = data.sections.reduce((sum, s) => sum + s.rowSpanHint, 0);
    if (topRowSum > 24) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Top-level rowSpanHint sum is ${topRowSum}; must be ≤ 24`,
        path: ["sections"],
      });
    }

    const blockIds = new Set<string>();
    const collectBlockIds = (sections: StrategistSection[]) => {
      for (const section of sections) {
        for (const block of section.blocks) {
          if (blockIds.has(block.blockId)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `Duplicate blockId: ${block.blockId}`,
              path: ["sections"],
            });
          }
          blockIds.add(block.blockId);
        }
        if (section.nestedSections?.length) {
          collectBlockIds(section.nestedSections);
        }
      }
    };
    collectBlockIds(data.sections);

    const lockPrefix = data.iconCollectionLock.prefix;
    const checkIcons = (sections: StrategistSection[]) => {
      for (const section of sections) {
        for (const block of section.blocks) {
          if (
            block.iconSemantic &&
            block.iconSemantic.prefix !== lockPrefix
          ) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `Icon prefix ${block.iconSemantic.prefix} must match iconCollectionLock.prefix ${lockPrefix}`,
              path: ["sections"],
            });
          }
        }
        if (section.nestedSections?.length) {
          checkIcons(section.nestedSections);
        }
      }
    };
    checkIcons(data.sections);

    for (const flow of data.narrativeFlow) {
      const exists = data.sections.some((s) => s.id === flow.sectionId);
      if (!exists) {
        const nested = data.sections.some((s) =>
          s.nestedSections?.some((n: StrategistSection) => n.id === flow.sectionId)
        );
        if (!nested) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `narrativeFlow references unknown sectionId: ${flow.sectionId}`,
            path: ["narrativeFlow"],
          });
        }
      }
    }
  });

export const FORBIDDEN_HANDOFF_KEYS = [
  "colStart",
  "rowStart",
  "colSpan",
  "rowSpan",
  "subgrid",
  "LayoutDocument",
  "x",
  "y",
  "width",
  "height",
  "fontSize",
] as const;

export function assertNoForbiddenLayoutKeys(value: unknown, path = ""): string[] {
  const errors: string[] = [];
  if (value === null || typeof value !== "object") {
    return errors;
  }
  if (Array.isArray(value)) {
    value.forEach((item, i) => {
      errors.push(...assertNoForbiddenLayoutKeys(item, `${path}[${i}]`));
    });
    return errors;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const keyPath = path ? `${path}.${key}` : key;
    if ((FORBIDDEN_HANDOFF_KEYS as readonly string[]).includes(key)) {
      errors.push(`Forbidden layout key "${key}" at ${keyPath}`);
    }
    errors.push(...assertNoForbiddenLayoutKeys(child, keyPath));
  }
  return errors;
}
