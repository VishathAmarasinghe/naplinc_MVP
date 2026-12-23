import type { StrategistHandoff } from "../../contentStrategist/types";
import type { LayoutDocument } from "../types";
import type { LayoutNode } from "../types/layoutDocument.types";
import {
  buildNestedSectionNodeFromHandoff,
  buildTopLevelSectionNode,
  orderedHandoffSections,
} from "./compileHandoffToLayout";
import { validateLayoutDocumentGrid } from "./gridConstraints";
import { attachLayoutDesignSystem } from "./attachLayoutDesignSystem";
import { cloneLayoutDocument, createLayoutScaffold } from "./layoutScaffold";
import { mergeNestedIntoParent, mergeRootSection } from "./layoutMerge";
import { invokeLayoutPartAgent } from "./partAgentInvoke";
import {
  findHandoffNested,
  findHandoffSection,
  planLlmLayoutParts,
  planStepwiseUnits,
  type LlmLayoutPart,
  type StepwiseBuildUnit,
} from "./partPlan";
import { layoutDocumentSchema } from "../schemas/layoutDocument.schema";
import {
  createLayoutCompilerRunContext,
  MAX_PART_AGENT_RETRIES,
  type LayoutCompilerRunContext,
} from "../types";
import { buildFallbackLayoutDocument } from "../fallback";
import { hasLlm } from "../../../../lib/llm";
import { layoutDocumentWithPendingPreview } from "./layoutPreview";
import { resolveIconsFromHandoff } from "../tools/resolveHandoffIcons.tool";

export type LlmStepwiseProgress =
  | {
      phase: "layout_scaffold";
      layoutDocument: LayoutDocument;
      units: StepwiseBuildUnit[];
    }
  | {
      phase: "unit_started";
      unit: StepwiseBuildUnit;
      rowStart?: number;
      rowSpan?: number;
    }
  | {
      phase: "unit_completed";
      unit: StepwiseBuildUnit;
      layoutDocument: LayoutDocument;
      validation: { ok: boolean; errors: string[]; warnings: string[] };
      usedFallback: boolean;
    }
  | {
      phase: "layout_complete";
      layoutDocument: LayoutDocument;
      chatSummary: string;
      usedFallback: boolean;
    };

export type PartInvokeFn = (
  ctx: LayoutCompilerRunContext,
  part: LlmLayoutPart,
  retryErrors?: string[]
) => Promise<void>;

export type LlmStepwiseCompileOptions = {
  onProgress?: (event: LlmStepwiseProgress) => void | Promise<void>;
  signal?: AbortSignal;
  model?: string;
  temperature?: number;
  /** When set (e.g. SSE stream), runs the LLM with custom streaming per part. */
  invokePart?: PartInvokeFn;
};

export type LlmStepwiseCompileResult = {
  layoutDocument: LayoutDocument;
  chatSummary: string;
  usedFallback: boolean;
  fallbackPartIds: string[];
};

function checkAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new Error("Aborted");
  }
}

function unitStartedForPart(part: LlmLayoutPart): StepwiseBuildUnit {
  return {
    id: part.partId,
    kind: part.kind === "nested_section" ? "nested" : "section",
    sectionId: part.sectionId,
    parentSectionId: part.parentSectionId,
    label: part.label,
  };
}

function applyDeterministicPartFallback(
  ctx: LayoutCompilerRunContext,
  part: LlmLayoutPart
): void {
  const iconPrefix = ctx.handoff.iconCollectionLock.prefix;
  const section = findHandoffSection(ctx.handoff, part.sectionId);
  if (!section) return;

  if (part.kind === "nested_section" && part.nestedSectionId) {
    const nested = findHandoffNested(section, part.nestedSectionId);
    if (!nested) return;
    const node = buildNestedSectionNodeFromHandoff(
      nested,
      iconPrefix,
      part.parentRowSpan ?? section.rowSpanHint
    );
    const parentInDoc = ctx.layoutDocument.root.children?.some(
      (c: LayoutNode) => c.id === part.parentSectionId
    );
    if (parentInDoc && part.parentSectionId) {
      ctx.layoutDocument = mergeNestedIntoParent(
        ctx.layoutDocument,
        part.parentSectionId,
        node
      );
    } else {
      ctx.pendingNested[part.nestedSectionId] = node;
    }
    return;
  }

  const node = buildTopLevelSectionNode(section, part.rowStart, iconPrefix);
  const nestedIds = section.nestedSections?.map((n: { id: string }) => n.id) ?? [];
  for (const nestedId of nestedIds) {
    const pending = ctx.pendingNested[nestedId];
    if (pending) {
      const idx = node.children?.findIndex((c) => c.id === nestedId) ?? -1;
      if (idx >= 0 && node.children) {
        node.children[idx] = pending;
      } else {
        node.children = [...(node.children ?? []), pending];
      }
      delete ctx.pendingNested[nestedId];
    }
  }
  ctx.layoutDocument = mergeRootSection(ctx.layoutDocument, node);
}

async function runOnePart(
  ctx: LayoutCompilerRunContext,
  part: LlmLayoutPart,
  options: LlmStepwiseCompileOptions | undefined,
  fallbackPartIds: string[]
): Promise<void> {
  checkAborted(options?.signal);

  let lastErrors: string[] | undefined;
  let completed = false;

  for (let attempt = 0; attempt <= MAX_PART_AGENT_RETRIES; attempt += 1) {
    checkAborted(options?.signal);
    ctx.currentPart = part;
    ctx.lastPartErrors = null;

    if (hasLlm()) {
      if (options?.invokePart) {
        await options.invokePart(ctx, part, lastErrors);
      } else {
        await invokeLayoutPartAgent(ctx, part, {
          model: options?.model,
          temperature: options?.temperature,
          signal: options?.signal,
          retryErrors: lastErrors,
        });
      }
    }

    if (ctx.completedPartIds.includes(part.partId)) {
      completed = true;
      break;
    }

    lastErrors = ctx.lastPartErrors ?? ["Agent did not call submit_part_layout."];
    if (attempt >= MAX_PART_AGENT_RETRIES) break;
  }

  if (!completed) {
    applyDeterministicPartFallback(ctx, part);
    if (!ctx.completedPartIds.includes(part.partId)) {
      ctx.completedPartIds.push(part.partId);
    }
    fallbackPartIds.push(part.partId);
  }
}

export async function compileHandoffLlmStepwise(
  handoff: StrategistHandoff,
  options?: LlmStepwiseCompileOptions & {
    runContext?: LayoutCompilerRunContext;
  }
): Promise<LlmStepwiseCompileResult> {
  const units = planStepwiseUnits(handoff);
  const parts = planLlmLayoutParts(handoff);
  const ctx =
    options?.runContext ??
    createLayoutCompilerRunContext(handoff, createLayoutScaffold(handoff));
  const fallbackPartIds: string[] = [];

  checkAborted(options?.signal);
  await options?.onProgress?.({
    phase: "layout_scaffold",
    layoutDocument: cloneLayoutDocument(ctx.layoutDocument),
    units,
  });

  ctx.resolvedIcons = resolveIconsFromHandoff(handoff);

  if (!hasLlm()) {
    const fallback = buildFallbackLayoutDocument(handoff);
    await options?.onProgress?.({
      phase: "layout_complete",
      layoutDocument: fallback.layoutDocument,
      chatSummary: fallback.chatSummary,
      usedFallback: true,
    });
    return {
      layoutDocument: fallback.layoutDocument,
      chatSummary: fallback.chatSummary,
      usedFallback: true,
      fallbackPartIds: parts.map((p) => p.partId),
    };
  }

  for (const part of parts) {
    await options?.onProgress?.({
      phase: "unit_started",
      unit: unitStartedForPart(part),
      rowStart: part.rowStart,
      rowSpan: part.rowSpan,
    });

    const usedFallbackBefore = fallbackPartIds.length;
    await runOnePart(ctx, part, options, fallbackPartIds);
    const usedFallbackForPart = fallbackPartIds.length > usedFallbackBefore;

    const iconPrefix = handoff.iconCollectionLock.prefix;
    const docForCheck = layoutDocumentWithPendingPreview(ctx);
    const gridValidation = validateLayoutDocumentGrid(docForCheck.root, {
      iconPrefix,
      maxRootRows: docForCheck.canvas.grid.rows,
    });
    const parsed = layoutDocumentSchema.safeParse(docForCheck);
    const schemaErrors = parsed.success
      ? []
      : parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    const allErrors = [...gridValidation.errors, ...schemaErrors];

    const completedUnit: StepwiseBuildUnit = {
      id: part.partId,
      kind: part.kind === "nested_section" ? "nested" : "section",
      sectionId: part.sectionId,
      parentSectionId: part.parentSectionId,
      label: part.label,
    };

    await options?.onProgress?.({
      phase: "unit_completed",
      unit: completedUnit,
      layoutDocument: cloneLayoutDocument(layoutDocumentWithPendingPreview(ctx)),
      validation: {
        ok: allErrors.length === 0,
        errors: allErrors,
        warnings: gridValidation.warnings,
      },
      usedFallback: usedFallbackForPart,
    });

    if (allErrors.length > 0) {
      throw new Error(
        `Part "${part.partId}" failed validation: ${allErrors.slice(0, 5).join("; ")}`
      );
    }
  }

  const finalDoc = layoutDocumentSchema.parse(
    attachLayoutDesignSystem(ctx.layoutDocument, handoff)
  ) as LayoutDocument;
  const sectionOrder = orderedHandoffSections(handoff)
    .map((s) => s.id)
    .join(" → ");
  const usedFallback = fallbackPartIds.length > 0;
  const chatSummary = usedFallback
    ? `LLM stepwise layout for "${handoff.title}" (${sectionOrder}) with deterministic fallback on: ${fallbackPartIds.join(", ")}.`
    : `LLM stepwise layout for "${handoff.title}": ${sectionOrder} on 12×24 grid (icons: ${handoff.iconCollectionLock.prefix}).`;

  await options?.onProgress?.({
    phase: "layout_complete",
    layoutDocument: finalDoc,
    chatSummary,
    usedFallback,
  });

  return {
    layoutDocument: finalDoc,
    chatSummary,
    usedFallback,
    fallbackPartIds,
  };
}
