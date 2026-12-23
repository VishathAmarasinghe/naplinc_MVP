import { z } from "zod";
import { tool } from "langchain";
import type { ContentStrategistDeps } from "../deps";
import {
  FINALIZE_KPI_EXAMPLE,
  formatValidationErrors,
} from "../lib/formatValidationErrors";
import { normalizeStrategistHandoffInput } from "../lib/handoffNormalize";
import { unwrapToolArgs } from "../lib/unwrapToolArgs";
import { validateHandoffVariety } from "../lib/handoffVarietyValidation";
import { validateAndFixHandoffIconSemantics } from "../lib/validateHandoffIcons";
import { getColorPresetById } from "../services/colorPresets.service";
import { getFontComboById } from "../services/fontCombos.service";
import {
  assertNoForbiddenLayoutKeys,
  strategistHandoffSchema,
} from "../schemas/strategistHandoff.schema";
import type { StrategistHandoff } from "../types";
import { MAX_FINALIZE_ATTEMPTS } from "../types";

/**
 * Permissive input schema for the LLM — normalization + strict Zod run in execute.
 */
export const finalizeStrategistHandoffInputSchema = z
  .object({
    schemaVersion: z.literal(1),
    thinkingTrace: z.record(z.unknown()),
    canvasPreset: z.enum(["linkedin_1_1", "linkedin_4_5"]),
    title: z.string(),
    designSystem: z.record(z.unknown()),
    globalGridPlan: z.record(z.unknown()),
    narrativeFlow: z.array(z.record(z.unknown())),
    sections: z.array(z.record(z.unknown())),
    iconCollectionLock: z.record(z.unknown()),
    chatSummary: z.string(),
  })
  .passthrough();

export type FinalizeStrategistHandoffInput = z.infer<
  typeof finalizeStrategistHandoffInputSchema
>;

export type FinalizeStrategistHandoffResult =
  | {
      ok: true;
      handoff: StrategistHandoff;
      message: string;
    }
  | {
      ok: false;
      errors: string[];
      attempt: number;
      maxAttempts: number;
      stopRetrying?: boolean;
      fixGuide?: string;
    };

export async function executeFinalizeStrategistHandoff(
  rawArgs: unknown,
  deps: ContentStrategistDeps
): Promise<FinalizeStrategistHandoffResult> {
  deps.runContext.finalizeAttempts += 1;
  const attempt = deps.runContext.finalizeAttempts;

  if (attempt > MAX_FINALIZE_ATTEMPTS) {
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      stopRetrying: true,
      errors: [
        `Maximum finalize attempts (${MAX_FINALIZE_ATTEMPTS}) exceeded. Use the fix guide and correct KPI shape before calling again.`,
      ],
      fixGuide: FINALIZE_KPI_EXAMPLE,
    };
  }

  const unwrapped = unwrapToolArgs<FinalizeStrategistHandoffInput>(rawArgs);
  const normalized = normalizeStrategistHandoffInput(unwrapped, deps.runContext);

  const forbidden = assertNoForbiddenLayoutKeys(normalized);
  if (forbidden.length > 0) {
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      errors: forbidden,
      fixGuide: FINALIZE_KPI_EXAMPLE,
    };
  }

  const parsed = strategistHandoffSchema.safeParse(normalized);
  if (!parsed.success) {
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      errors: formatValidationErrors(parsed.error.issues),
      fixGuide: FINALIZE_KPI_EXAMPLE,
    };
  }

  let handoff = parsed.data;

  const iconValidation = await validateAndFixHandoffIconSemantics(handoff);
  if (!iconValidation.ok) {
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      errors: iconValidation.errors,
      fixGuide: FINALIZE_KPI_EXAMPLE,
    };
  }
  handoff = iconValidation.handoff;

  const varietyErrors = validateHandoffVariety(handoff);
  if (varietyErrors.length > 0) {
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      errors: varietyErrors,
      fixGuide: FINALIZE_KPI_EXAMPLE,
    };
  }

  if (!getColorPresetById(handoff.designSystem.colorPresetId)) {
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      errors: [
        `Unknown designSystem.colorPresetId: ${handoff.designSystem.colorPresetId}. Call list_color_presets and select_color_preset.`,
      ],
      fixGuide: FINALIZE_KPI_EXAMPLE,
    };
  }

  if (!getFontComboById(handoff.designSystem.fontComboId)) {
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      errors: [
        `Unknown designSystem.fontComboId: ${handoff.designSystem.fontComboId}. Call list_font_combos and select_font_combo.`,
      ],
      fixGuide: FINALIZE_KPI_EXAMPLE,
    };
  }

  deps.runContext.finalizedHandoff = handoff;
  const iconNote =
    iconValidation.fixes.length > 0
      ? ` Icon names corrected: ${iconValidation.fixes.map((f) => `${f.blockId} "${f.from}"→"${f.to}"`).join("; ")}.`
      : "";
  return {
    ok: true,
    handoff,
    message: `Handoff accepted.${iconNote} Do not call any more tools — the run is complete.`,
  };
}

export function createFinalizeStrategistHandoffTool(deps: ContentStrategistDeps) {
  return tool(
    async (args: FinalizeStrategistHandoffInput) => {
      const result = await executeFinalizeStrategistHandoff(args, deps);
      return JSON.stringify(result);
    },
    {
      name: "finalize_strategist_handoff",
      description: `Submit the complete Strategist Handoff Package. Max ${MAX_FINALIZE_ATTEMPTS} validation attempts.

STRUCTURE (required):
- compilerGuidance: memorySentenceRole, eyeFlow, designDecisions { palette, fonts, iconCollection, layoutStory }.
- At least 2 top-level sections: hero (rowSpanHint ~14) + footer (rowSpanHint ~10).
- Each section: sectionPurpose, rowBudgetRationale, notesForAgent2, narrativeRole.
- Each block: blockPurpose (KPI blocks may include supportsMemorySentence).
- hero.blocks: ONLY title + subtitle (string content).
- hero.nestedSections: one stats section with 3 kpi_block children.
- Each kpi_block.content MUST be object: { "value": "3×", "label": "Short label" } — NOT a string, NOT { stat: "..." }.
- notesForAgent2: spatial intent in words only — NO grid coordinates.

${FINALIZE_KPI_EXAMPLE}`,
      schema: finalizeStrategistHandoffInputSchema,
    }
  );
}
