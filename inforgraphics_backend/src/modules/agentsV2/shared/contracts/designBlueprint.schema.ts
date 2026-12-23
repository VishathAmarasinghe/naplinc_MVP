import { z } from "zod";
import { canvasPresetSchema } from "../../../../types/canvas";
import { storyArchetypeIdSchema } from "./intentRoute.schema";

/** Blueprint string fields with a 120-char cap (memorySentence, etc.). */
export function truncateBlueprintText(value: string, max = 120): string {
  const trimmed = value.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, Math.max(1, max - 1))}…`;
}

function preprocessOptionalBlueprintText(
  val: unknown,
  max = 120
): string | undefined {
  if (val == null) return undefined;
  if (typeof val !== "string") return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  return truncateBlueprintText(trimmed, max);
}

/** Visual presentation pattern — drives template routing downstream (not templates themselves). */
export const visualPatternSchema = z.enum([
  "hero_statement",
  "stat_highlight",
  "two_column_comparison",
  "step_by_step_vertical",
  "timeline_flow",
  "grid_cards",
  "framework_blocks",
  "grouped_catalog",
  "footer_cta",
]);

export type VisualPattern = z.infer<typeof visualPatternSchema>;

export const blueprintSectionRoleSchema = z.enum([
  "hook",
  "problem",
  "comparison",
  "process",
  "framework",
  "catalog",
  "proof",
  "cta",
  "closing",
]);

export const blueprintPrioritySchema = z.enum([
  "critical",
  "high",
  "medium",
  "low",
]);

export const blueprintDensityTargetSchema = z.enum([
  "low",
  "medium",
  "high",
  "controlled_high",
]);

export const blueprintComponentTypeSchema = z.enum([
  "hero_statement",
  "kpi",
  "list",
  "feature",
  "steps",
  "comparison",
  "grid",
  "timeline",
  "footer_cta",
  "title",
  "body",
]);

export const blueprintComponentSchema = z.object({
  type: blueprintComponentTypeSchema,
  count: z.number().int().positive(),
  structure: z.array(z.string().min(1)).default([]),
});

export const blueprintSectionConstraintsSchema = z.object({
  maxLines: z.number().int().positive().optional(),
  maxItems: z.number().int().positive().optional(),
  mustInclude: z.array(z.string().min(1)).default([]),
  mustAvoid: z.array(z.string().min(1)).default([]),
});

export const blueprintSectionSchema = z.object({
  id: z.string().min(1),
  role: blueprintSectionRoleSchema,
  purpose: z.string().min(1).max(280),
  visualPattern: visualPatternSchema,
  priority: blueprintPrioritySchema,
  densityTarget: blueprintDensityTargetSchema,
  /** Percent of canvas vertical budget (0–100); normalized across sections if sum ≠ 100. */
  canvasHeightPct: z.number().min(1).max(100).optional(),
  components: z.array(blueprintComponentSchema).min(1),
  layoutRules: z.array(z.string().min(1)).default([]),
  constraints: blueprintSectionConstraintsSchema.default({
    mustInclude: [],
    mustAvoid: [],
  }),
  visualIntent: z
    .object({
      focus: z.enum(["single_point", "balanced", "hierarchical", "split"]).optional(),
      readingFlow: z
        .enum(["top_down", "left_right", "z_pattern"])
        .optional(),
    })
    .optional(),
});

export const blueprintIntentSchema = z.object({
  goal: z.enum(["educate", "viral", "authority", "conversion"]),
  audience: z.string().min(1),
  depth: z.enum(["overview", "tactical", "deep"]),
  style: z.enum([
    "minimal_clean",
    "dense_information_rich",
    "bold_viral",
  ]),
  coreMessage: z.string().min(1).max(200).optional(),
});

export const blueprintBudgetSchema = z.object({
  canvasPreset: canvasPresetSchema,
  distribution: z.object({
    hook: z.number().min(0).max(100),
    body: z.number().min(0).max(100),
    cta: z.number().min(0).max(100),
  }),
  densityStrategy: z.enum(["balanced", "top_heavy", "bottom_heavy"]),
});

export const blueprintApprovalSchema = z.object({
  status: z.enum(["draft", "needs_user_input", "locked"]),
  iterations: z.number().int().min(0).default(0),
  userOverrides: z.array(z.string()).default([]),
});

export const designBlueprintSchema = z
  .object({
    version: z.literal(1),
    title: z.string().min(1).max(120),
    archetypeId: storyArchetypeIdSchema,
    intent: blueprintIntentSchema,
    narrativeFlow: z.array(z.string().min(1)).min(1),
    sections: z.array(blueprintSectionSchema).min(2).max(12),
    budget: blueprintBudgetSchema,
    approval: blueprintApprovalSchema,
    memorySentence: z.preprocess(
      (val) => preprocessOptionalBlueprintText(val, 120),
      z.string().min(1).max(120).optional()
    ),
    chatSummary: z.string().max(800).optional(),
  })
  .superRefine((data, ctx) => {
    const sectionIds = new Set<string>();
    for (const section of data.sections) {
      if (sectionIds.has(section.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate section id: ${section.id}`,
          path: ["sections"],
        });
      }
      sectionIds.add(section.id);
    }

    for (const flowId of data.narrativeFlow) {
      if (!sectionIds.has(flowId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `narrativeFlow references unknown section id: ${flowId}`,
          path: ["narrativeFlow"],
        });
      }
    }

    const distSum =
      data.budget.distribution.hook +
      data.budget.distribution.body +
      data.budget.distribution.cta;
    if (distSum < 90 || distSum > 110) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `budget.distribution should sum to ~100 (got ${distSum})`,
        path: ["budget", "distribution"],
      });
    }
  });

export type DesignBlueprint = z.infer<typeof designBlueprintSchema>;
export type BlueprintSection = z.infer<typeof blueprintSectionSchema>;

/** LLM finalize tool input — sections may be partial; server merges drafts. */
export const finalizeDesignBlueprintInputSchema = z
  .object({
    version: z.literal(1).optional(),
    title: z.string().optional(),
    archetypeId: storyArchetypeIdSchema.optional(),
    intent: z.record(z.unknown()).optional(),
    narrativeFlow: z.array(z.string()).optional(),
    sections: z.array(z.record(z.unknown())).optional(),
    budget: z.record(z.unknown()).optional(),
    approval: z.record(z.unknown()).optional(),
    memorySentence: z.string().optional(),
    chatSummary: z.string().optional(),
  })
  .passthrough();

export const FORBIDDEN_BLUEPRINT_KEYS = [
  "colStart",
  "rowStart",
  "colSpan",
  "rowSpan",
  "templateId",
  "bodyHtml",
  "bodyCss",
  "LayoutDocument",
] as const;

export function assertNoForbiddenBlueprintKeys(
  value: unknown,
  path = ""
): string[] {
  const errors: string[] = [];
  if (value == null || typeof value !== "object") return errors;
  if (Array.isArray(value)) {
    value.forEach((item, i) => {
      errors.push(...assertNoForbiddenBlueprintKeys(item, `${path}[${i}]`));
    });
    return errors;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const keyPath = path ? `${path}.${key}` : key;
    if ((FORBIDDEN_BLUEPRINT_KEYS as readonly string[]).includes(key)) {
      errors.push(`Forbidden key "${key}" at ${keyPath}`);
    }
    errors.push(...assertNoForbiddenBlueprintKeys(child, keyPath));
  }
  return errors;
}
