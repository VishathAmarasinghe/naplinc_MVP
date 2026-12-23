import {
  semanticLayoutSpecSchema,
  type PartialSection,
  type SemanticLayoutSpec,
} from "../../shared/contracts/semanticLayoutSpec.schema";
import type { StrategyToolContext } from "../strategyToolContext";
import { getColorPresetById, getFontComboById } from "../../shared/catalog";
import {
  mergeDraftSectionsIntoNormalized,
  normalizeSemanticSpecInput,
  normalizeSectionFromDraft,
} from "./specNormalize";
import { validateSpecVariety } from "./specVarietyValidation";
import { validateAndFixSpecIcons } from "./validateSpecIcons";

export type DraftRecoveryResult =
  | { ok: true; spec: SemanticLayoutSpec }
  | { ok: false; errors: string[] };

function buildIconsFromSections(
  spec: SemanticLayoutSpec
): SemanticLayoutSpec["icons"] {
  const icons: SemanticLayoutSpec["icons"] = { ...spec.icons };
  const prefix = spec.designIntent.iconTheme;

  for (const section of spec.sections) {
    for (const block of section.blocks) {
      if (block.type !== "feature" && block.type !== "kpi") continue;
      const key =
        block.iconKey ??
        (block.type === "feature" && block.iconQuery
          ? block.iconQuery
          : `${section.id}-${block.type}`);
      if (icons[key]) continue;
      const query =
        block.type === "feature"
          ? block.iconQuery ?? block.content
          : block.label;
      const name = String(query)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 32);
      icons[key] = { prefix, name: name || "verified" };
    }
  }

  return icons;
}

/**
 * Build a valid spec from streamed section drafts (and optional partial finalize metadata).
 */
export async function buildSemanticSpecFromDraftSections(
  ctx: StrategyToolContext,
  finalizeHints?: Record<string, unknown>
): Promise<DraftRecoveryResult> {
  const route = ctx.intentRoute;
  const draftIds = Object.keys(ctx.draftSections);
  if (!route || draftIds.length < 2) {
    return { ok: false, errors: ["Not enough section drafts to recover spec."] };
  }

  const draftSections = draftIds
    .map((id) => normalizeSectionFromDraft(ctx.draftSections[id]!))
    .filter((s) => s.blocks.length > 0);

  if (draftSections.length < 2) {
    return { ok: false, errors: ["Section drafts are missing blocks."] };
  }

  const hints = finalizeHints ?? {};
  const normalized = mergeDraftSectionsIntoNormalized(
    normalizeSemanticSpecInput(
      {
        ...hints,
        sections: Array.isArray(hints.sections) ? hints.sections : draftSections,
      },
      ctx
    ),
    ctx
  );

  const parsed = semanticLayoutSpecSchema.safeParse(normalized);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((i) => i.message),
    };
  }

  let spec: SemanticLayoutSpec = {
    ...parsed.data,
    icons: {
      ...buildIconsFromSections(parsed.data),
      ...parsed.data.icons,
    },
    meta: {
      ...parsed.data.meta,
      chatSummary:
        parsed.data.meta.chatSummary ??
        `Recovered semantic spec from ${draftSections.length} streamed section drafts.`,
    },
  };

  const iconValidation = await validateAndFixSpecIcons(spec);
  if (!iconValidation.ok) {
    return { ok: false, errors: iconValidation.errors };
  }
  spec = iconValidation.spec;

  const varietyErrors = validateSpecVariety(spec);
  if (varietyErrors.length > 0) {
    return { ok: false, errors: varietyErrors };
  }

  const colorId = spec.designIntent.colorPresetId;
  if (colorId && !getColorPresetById(colorId)) {
    return { ok: false, errors: [`Unknown colorPresetId: ${colorId}`] };
  }

  const fontId = spec.designIntent.fontComboId;
  if (fontId && !getFontComboById(fontId)) {
    return { ok: false, errors: [`Unknown fontComboId: ${fontId}`] };
  }

  return { ok: true, spec };
}

export async function recoverSemanticSpecFromDrafts(
  ctx: StrategyToolContext,
  finalizeHints?: Record<string, unknown>
): Promise<SemanticLayoutSpec | null> {
  const result = await buildSemanticSpecFromDraftSections(ctx, finalizeHints);
  if (!result.ok) return null;

  ctx.finalizedSpec = result.spec;
  ctx.emit({ type: "strategy.complete", spec: result.spec });
  return result.spec;
}

export function hasRecoverableDraftSections(ctx: StrategyToolContext): boolean {
  return (
    Object.keys(ctx.draftSections).length >= 2 &&
    Object.values(ctx.draftSections).some(
      (s) => Array.isArray(s.blocks) && s.blocks.length > 0
    )
  );
}

export function draftSectionCount(ctx: StrategyToolContext): number {
  return Object.keys(ctx.draftSections).length;
}
