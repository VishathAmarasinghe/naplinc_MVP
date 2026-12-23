import { z } from "zod";
import { tool } from "langchain";
import type { StrategyAgentDeps } from "../strategyToolContext";
import { unwrapToolArgs } from "../../shared/lib/unwrapToolArgs";
import {
  FINALIZE_KPI_EXAMPLE,
  formatValidationErrors,
} from "../../shared/lib/formatValidationErrors";
import {
  assertNoForbiddenLayoutKeys,
  finalizeSemanticSpecInputSchema,
  semanticLayoutSpecSchema,
} from "../../shared/contracts/semanticLayoutSpec.schema";
import type { SemanticLayoutSpec } from "../../shared/contracts/semanticLayoutSpec.schema";
import { getColorPresetById, getFontComboById } from "../../shared/catalog";
import { normalizeSemanticSpecInput } from "../services/specNormalize";
import {
  hasRecoverableDraftSections,
  recoverSemanticSpecFromDrafts,
} from "../services/buildSpecFromDraftSections";
import { validateSpecVariety } from "../services/specVarietyValidation";
import { validateAndFixSpecIcons } from "../services/validateSpecIcons";
import { MAX_FINALIZE_ATTEMPTS } from "../strategyToolContext";

export type FinalizeSemanticSpecResult =
  | { ok: true; spec: SemanticLayoutSpec; message: string }
  | {
      ok: false;
      errors: string[];
      attempt: number;
      maxAttempts: number;
      stopRetrying?: boolean;
      fixGuide?: string;
    };

async function tryAcceptFromDraftSections(
  deps: StrategyAgentDeps,
  finalizeHints: Record<string, unknown>
): Promise<FinalizeSemanticSpecResult | null> {
  if (!hasRecoverableDraftSections(deps.toolContext)) return null;
  const spec = await recoverSemanticSpecFromDrafts(
    deps.toolContext,
    finalizeHints
  );
  if (!spec) return null;
  return {
    ok: true,
    spec,
    message:
      "Semantic spec accepted from streamed section drafts. Do not call any more tools.",
  };
}

export async function executeFinalizeSemanticSpec(
  rawArgs: unknown,
  deps: StrategyAgentDeps
): Promise<FinalizeSemanticSpecResult> {
  deps.toolContext.finalizeAttempts += 1;
  const attempt = deps.toolContext.finalizeAttempts;
  const unwrapped = unwrapToolArgs<Record<string, unknown>>(rawArgs);

  if (attempt > MAX_FINALIZE_ATTEMPTS) {
    const fromDrafts = await tryAcceptFromDraftSections(deps, unwrapped);
    if (fromDrafts) return fromDrafts;
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      stopRetrying: true,
      errors: [
        `Maximum finalize attempts (${MAX_FINALIZE_ATTEMPTS}) exceeded.`,
      ],
      fixGuide: FINALIZE_KPI_EXAMPLE,
    };
  }

  const normalized = normalizeSemanticSpecInput(unwrapped, deps.toolContext);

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

  const parsed = semanticLayoutSpecSchema.safeParse(normalized);
  if (!parsed.success) {
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      errors: formatValidationErrors(parsed.error.issues),
      fixGuide: FINALIZE_KPI_EXAMPLE,
    };
  }

  let spec = parsed.data;

  const iconValidation = await validateAndFixSpecIcons(spec);
  if (!iconValidation.ok) {
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      errors: iconValidation.errors,
      fixGuide: FINALIZE_KPI_EXAMPLE,
    };
  }
  spec = iconValidation.spec;

  const varietyErrors = validateSpecVariety(spec);
  if (varietyErrors.length > 0) {
    if (attempt >= MAX_FINALIZE_ATTEMPTS) {
      const fromDrafts = await tryAcceptFromDraftSections(deps, unwrapped);
      if (fromDrafts) return fromDrafts;
    }
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      stopRetrying: attempt >= MAX_FINALIZE_ATTEMPTS,
      errors: varietyErrors,
      fixGuide: FINALIZE_KPI_EXAMPLE,
    };
  }

  const colorId = spec.designIntent.colorPresetId;
  if (colorId && !getColorPresetById(colorId)) {
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      errors: [
        `Unknown designIntent.colorPresetId: ${colorId}. Call list_color_presets and select_color_preset.`,
      ],
      fixGuide: FINALIZE_KPI_EXAMPLE,
    };
  }

  const fontId = spec.designIntent.fontComboId;
  if (fontId && !getFontComboById(fontId)) {
    return {
      ok: false,
      attempt,
      maxAttempts: MAX_FINALIZE_ATTEMPTS,
      errors: [
        `Unknown designIntent.fontComboId: ${fontId}. Call list_font_combos and select_font_combo.`,
      ],
      fixGuide: FINALIZE_KPI_EXAMPLE,
    };
  }

  deps.toolContext.finalizedSpec = spec;
  deps.toolContext.emit({
    type: "strategy.complete",
    spec,
  });

  const iconNote =
    iconValidation.fixes.length > 0
      ? ` Icon names corrected: ${iconValidation.fixes.map((f) => `${f.key} "${f.from}"→"${f.to}"`).join("; ")}.`
      : "";

  return {
    ok: true,
    spec,
    message: `Semantic spec accepted.${iconNote} Do not call any more tools.`,
  };
}

export function createFinalizeSemanticSpecTool(deps: StrategyAgentDeps) {
  return tool(
    async (args: z.infer<typeof finalizeSemanticSpecInputSchema>) =>
      JSON.stringify(await executeFinalizeSemanticSpec(args, deps)),
    {
      name: "finalize_semantic_spec",
      description: `Submit the complete SemanticLayoutSpec (version 2). Max ${MAX_FINALIZE_ATTEMPTS} validation attempts.

WORKFLOW:
1. Call emit_section_draft once per section first.
2. Call finalize_semantic_spec once with full sections[].blocks copied from those drafts.
   Streamed drafts are merged server-side, but you must still send complete blocks in finalize.

STRUCTURE:
- memorySentence, archetypeId, priorityOrder, 2–4 sections
- Each section: id, purpose, narrativeRole, rowSpanHint, blocks (required, non-empty)
- Block types: text, kpi, feature, list_item only
- designIntent: paletteCategory, fontCategory, iconTheme (use intent route defaults)
- icons: map of iconKey/iconQuery → { prefix, name }

NO grid coordinates. NO LayoutDocument.
Do NOT call color/font catalog tools unless route defaults are wrong.

${FINALIZE_KPI_EXAMPLE}`,
      schema: finalizeSemanticSpecInputSchema,
    }
  );
}
