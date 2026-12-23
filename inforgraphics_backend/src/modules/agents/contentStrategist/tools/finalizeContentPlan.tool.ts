import { z } from "zod";
import { tool } from "langchain";
import type { ContentStrategistDeps } from "../deps";
import { contentPlanToStrategistHandoff } from "../lib/contentPlanToHandoff";
import { strategistHandoffSchema } from "../schemas/strategistHandoff.schema";
import { normalizeContentPlanInput } from "../lib/contentPlanNormalize";
import { formatValidationErrors } from "../lib/formatValidationErrors";
import { unwrapToolArgs } from "../lib/unwrapToolArgs";
import {
  assertNoForbiddenContentPlanKeys,
  contentPlanSchema,
} from "../schemas/contentPlan.schema";
import type { ContentPlan } from "../schemas/contentPlan.schema";
import { getColorPresetById } from "../services/colorPresets.service";
import { getFontComboById } from "../services/fontCombos.service";
import type { StrategistHandoff } from "../types";
import { MAX_FINALIZE_ATTEMPTS } from "../types";

export const finalizeContentPlanInputSchema = z
  .object({
    schemaVersion: z.literal(2),
    thinkingTrace: z.record(z.unknown()),
    canvasPreset: z.enum(["linkedin_1_1", "linkedin_4_5"]),
    title: z.string(),
    designGuidance: z.record(z.unknown()),
    designSystem: z.record(z.unknown()),
    sections: z.array(z.record(z.unknown())),
    iconCollectionLock: z.record(z.unknown()),
    chatSummary: z.string(),
    enrichmentNotes: z.string().optional(),
  })
  .passthrough();

export type FinalizeContentPlanInput = z.infer<typeof finalizeContentPlanInputSchema>;

export type FinalizeContentPlanResult =
  | {
      ok: true;
      contentPlan: ContentPlan;
      handoff: StrategistHandoff;
      sectionCount: number;
      bodySectionCount: number;
      message: string;
    }
  | {
      ok: false;
      errors: string[];
      attempt: number;
      maxAttempts: number;
      stopRetrying?: boolean;
    };

export async function executeFinalizeContentPlan(
  rawArgs: unknown,
  deps: ContentStrategistDeps
): Promise<FinalizeContentPlanResult> {
  deps.runContext.finalizeAttempts += 1;
  const attempt = deps.runContext.finalizeAttempts;

  if (attempt > MAX_FINALIZE_ATTEMPTS) {
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      stopRetrying: true,
      errors: [
        `Maximum finalize attempts (${MAX_FINALIZE_ATTEMPTS}) exceeded. Fix validation errors and call finalize_content_plan again.`,
      ],
    };
  }

  const unwrapped = unwrapToolArgs<FinalizeContentPlanInput>(rawArgs);
  const normalized = normalizeContentPlanInput(
    unwrapped as Record<string, unknown>,
    deps.runContext
  );

  const forbidden = assertNoForbiddenContentPlanKeys(normalized);
  if (forbidden.length > 0) {
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      errors: forbidden,
    };
  }

  const parsed = contentPlanSchema.safeParse(normalized);
  if (!parsed.success) {
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      errors: formatValidationErrors(parsed.error.issues),
    };
  }

  let contentPlan = parsed.data;

  if (!getColorPresetById(contentPlan.designSystem.colorPresetId)) {
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      errors: [
        `Unknown designSystem.colorPresetId: ${contentPlan.designSystem.colorPresetId}. Call list_color_presets and select_color_preset.`,
      ],
    };
  }

  if (!getFontComboById(contentPlan.designSystem.fontComboId)) {
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      errors: [
        `Unknown designSystem.fontComboId: ${contentPlan.designSystem.fontComboId}. Call list_font_combos and select_font_combo.`,
      ],
    };
  }

  const brief = deps.runContext.userBrief;
  const briefWordCount = brief
    ? brief.topic.split(/\s+/).filter(Boolean).length +
      (brief.bullets ?? []).join(" ").split(/\s+/).filter(Boolean).length
    : 0;
  const bodyCount = contentPlan.sections.filter((s) => s.band === "body").length;

  if (briefWordCount < 12 && bodyCount < 2 && !contentPlan.enrichmentNotes?.trim()) {
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      errors: [
        "Sparse brief requires enrichment: add at least 2 body sections OR set enrichmentNotes explaining expansion.",
      ],
    };
  }

  deps.runContext.finalizedContentPlan = contentPlan;
  const handoff = strategistHandoffSchema.parse(
    contentPlanToStrategistHandoff(contentPlan)
  );
  deps.runContext.finalizedHandoff = handoff;

  return {
    ok: true,
    contentPlan,
    handoff,
    sectionCount: contentPlan.sections.length,
    bodySectionCount: bodyCount,
    message:
      "Content plan accepted. Legacy handoff bridged for layout compiler. Do not call more tools — the run is complete.",
  };
}

export function createFinalizeContentPlanTool(deps: ContentStrategistDeps) {
  return tool(
    async (args: FinalizeContentPlanInput) => {
      const result = await executeFinalizeContentPlan(args, deps);
      return JSON.stringify(result);
    },
    {
      name: "finalize_content_plan",
      description: `Submit the complete ContentPlan (schemaVersion 2). Max ${MAX_FINALIZE_ATTEMPTS} attempts.

REQUIRED:
- Call get_canvas_context first.
- sections[]: each has band (header|body|footer), purpose, layoutIntent (plain English, ≥12 chars), content (JSON copy only — no HTML).
- At least 1 header, 1 body, 1 footer section.
- Sparse briefs: expand to multiple body sections; set enrichmentNotes.
- designGuidance: memorySentenceRole, eyeFlow, designDecisions.
- designSystem ids from list/select tools.

FORBIDDEN: HTML tags, templateId, rowSpanHint, layoutPatternId, archetypeId, globalGridPlan.`,
      schema: finalizeContentPlanInputSchema,
    }
  );
}
