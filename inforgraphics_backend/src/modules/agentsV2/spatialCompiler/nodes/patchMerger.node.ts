import type { PipelineStateType } from "../../shared/state/pipelineState";
import type { LayoutDocument } from "../../../agents/layoutCompiler/types";
import type { LayoutNode } from "../../../agents/layoutCompiler/types/layoutDocument.types";
import { mergePatches } from "../../patchEngine/applyPatch";
import { attachDesignSystemFromSpec } from "../lib/attachDesignSystemFromSpec";
import { validateMergedLayout } from "../../patchEngine/validateMergedLayout";
import { autoRecoverSection } from "../../validatorEngine";
import type { ValidationResult } from "../../validatorEngine";

export async function patchMergerNode(
  state: PipelineStateType
): Promise<Partial<PipelineStateType>> {
  if (!state.semanticSpec || !state.layout) {
    return {
      completedSteps: [...state.completedSteps, "patchMerger:skipped"],
    };
  }

  let layout = state.layout as unknown as LayoutDocument;
  const patches = state.pendingPatches ?? [];

  if (patches.length) {
    layout = mergePatches(layout, patches);
  }

  layout = attachDesignSystemFromSpec(layout, state.semanticSpec);
  const iconPrefix = state.semanticSpec.designIntent.iconTheme ?? "material-symbols";

  let validation: ValidationResult = validateMergedLayout(layout, iconPrefix);
  const sectionErrors = { ...(state.sectionErrors ?? {}) };

  if (!validation.valid) {
    let fixedAny = false;
    for (const section of layout.root.children ?? []) {
      const subgrid = {
        columns: section.subgrid?.columns ?? 12,
        rows: section.subgrid?.rows ?? section.grid?.rowSpan ?? 24,
      };
      const recovered = autoRecoverSection(section, {
        subgrid,
        iconPrefix,
        sectionId: section.id,
      });
      if (recovered.appliedFixes.length > 0) {
        fixedAny = true;
        const idx = layout.root.children!.findIndex((c: LayoutNode) => c.id === section.id);
        if (idx >= 0) layout.root.children![idx] = recovered.node;
      }
    }
    if (fixedAny) {
      validation = validateMergedLayout(layout, iconPrefix);
    }
  }

  if (!validation.valid) {
    sectionErrors._document = validation.errors.map((e) => e.message).join("; ");
  }

  return {
    layout: layout as unknown as Record<string, unknown>,
    sectionErrors,
    validation: validation as unknown as Record<string, unknown>,
    pendingPatches: [],
    completedSteps: [...state.completedSteps, "patchMerger"],
  };
}
