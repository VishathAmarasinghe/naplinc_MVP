import { z } from "zod";
import { tool } from "langchain";
import type { LayoutCompilerDeps } from "../deps";
import { unwrapToolArgs } from "../lib/unwrapToolArgs";
import { validateLayoutDocumentFull } from "../lib/validateLayoutDocument";
import {
  injectPendingNestedIntoSection,
  mergeNestedIntoParent,
  mergeRootSection,
} from "../lib/layoutMerge";
import { layoutDocumentWithPendingPreview } from "../lib/layoutPreview";
import { findHandoffSection } from "../lib/partPlan";
import { normalizeSubmitPartId, partIdMismatchMessage } from "../lib/partIdNormalize";
import { sanitizeLayoutNode } from "../lib/sanitizeLayoutNode";
import type { LayoutNode } from "../types/layoutDocument.types";
import type { LlmLayoutPart } from "../lib/partPlan";
import { MAX_PART_SUBMIT_ATTEMPTS } from "../types";

export type SubmitPartLayoutInput = {
  partId: string;
  sectionNode: Record<string, unknown>;
};

export type SubmitPartLayoutResult =
  | {
      ok: true;
      partId: string;
      message: string;
      validation: { ok: boolean; errors: string[]; warnings: string[] };
    }
  | {
      ok: false;
      partId: string;
      errors: string[];
      attempt: number;
      maxAttempts: number;
      stopRetrying?: boolean;
    };

function buildSubmitPartLayoutSchema(part: LlmLayoutPart) {
  const sectionNodeId = part.nestedSectionId ?? part.sectionId;
  return z.object({
    partId: z
      .literal(part.partId)
      .describe(
        `Orchestrator episode id — must be exactly "${part.partId}". NOT the same as sectionNode.id ("${sectionNodeId}").`
      ),
    sectionNode: z
      .record(z.unknown())
      .describe(
        `Single section node to merge. Its id field must be "${sectionNodeId}" (layout node id, no nested:/section: prefix).`
      ),
  });
}

export function executeSubmitPartLayout(
  rawArgs: unknown,
  deps: LayoutCompilerDeps
): SubmitPartLayoutResult {
  const ctx = deps.runContext;
  const part = ctx.currentPart;
  if (!part) {
    return {
      ok: false,
      partId: "unknown",
      errors: ["No active part — orchestrator must set currentPart before the agent runs."],
      attempt: 0,
      maxAttempts: MAX_PART_SUBMIT_ATTEMPTS,
    };
  }

  ctx.partAttempts[part.partId] = (ctx.partAttempts[part.partId] ?? 0) + 1;
  const attempt = ctx.partAttempts[part.partId];

  if (attempt > MAX_PART_SUBMIT_ATTEMPTS) {
    return {
      ok: false,
      partId: part.partId,
      errors: [`Maximum submit attempts (${MAX_PART_SUBMIT_ATTEMPTS}) for this part.`],
      attempt,
      maxAttempts: MAX_PART_SUBMIT_ATTEMPTS,
      stopRetrying: true,
    };
  }

  const args = unwrapToolArgs<SubmitPartLayoutInput>(rawArgs);
  const normalizedPartId = normalizeSubmitPartId(args.partId, part);
  if (normalizedPartId !== part.partId) {
    return {
      ok: false,
      partId: part.partId,
      errors: [partIdMismatchMessage(args.partId, part)],
      attempt,
      maxAttempts: MAX_PART_SUBMIT_ATTEMPTS,
    };
  }

  const iconPrefix = ctx.handoff.iconCollectionLock.prefix;
  let sectionNode = sanitizeLayoutNode(args.sectionNode);

  if (part.kind === "nested_section") {
    if (!part.nestedSectionId || !part.parentSectionId) {
      return {
        ok: false,
        partId: part.partId,
        errors: ["Invalid nested part metadata."],
        attempt,
        maxAttempts: MAX_PART_SUBMIT_ATTEMPTS,
      };
    }
    sectionNode = { ...sectionNode, id: part.nestedSectionId };
    if (sectionNode.subgrid?.rows && sectionNode.grid) {
      sectionNode = {
        ...sectionNode,
        grid: { ...sectionNode.grid, rowSpan: sectionNode.subgrid.rows },
      };
    }
    const parentInDoc = ctx.layoutDocument.root.children?.some(
      (c: LayoutNode) => c.id === part.parentSectionId
    );
    if (parentInDoc) {
      ctx.layoutDocument = mergeNestedIntoParent(
        ctx.layoutDocument,
        part.parentSectionId,
        sectionNode
      );
    } else {
      ctx.pendingNested[part.nestedSectionId] = sectionNode;
    }
  } else {
    const handoffSection = findHandoffSection(ctx.handoff, part.sectionId);
    const nestedIds =
      handoffSection?.nestedSections?.map((n: { id: string }) => n.id) ?? [];
    if (nestedIds.length > 0) {
      sectionNode = injectPendingNestedIntoSection(
        sectionNode,
        nestedIds,
        ctx.pendingNested
      );
      for (const nestedId of nestedIds) {
        delete ctx.pendingNested[nestedId];
      }
    }
    sectionNode = { ...sectionNode, id: part.sectionId };
    ctx.layoutDocument = mergeRootSection(ctx.layoutDocument, sectionNode);
  }

  const docForValidation =
    Object.keys(ctx.pendingNested).length > 0
      ? layoutDocumentWithPendingPreview(ctx)
      : ctx.layoutDocument;

  const validation = validateLayoutDocumentFull(docForValidation, iconPrefix);
  if (!validation.ok) {
    ctx.lastPartErrors = validation.errors;
    return {
      ok: false,
      partId: part.partId,
      errors: validation.errors.slice(0, 12),
      attempt,
      maxAttempts: MAX_PART_SUBMIT_ATTEMPTS,
    };
  }

  if (!ctx.completedPartIds.includes(part.partId)) {
    ctx.completedPartIds.push(part.partId);
  }
  ctx.lastPartErrors = null;

  return {
    ok: true,
    partId: part.partId,
    message: `Part "${part.partId}" merged and validated. Stop — do not call more tools.`,
    validation: {
      ok: true,
      errors: [],
      warnings: validation.warnings,
    },
  };
}

export function createSubmitPartLayoutTool(deps: LayoutCompilerDeps) {
  const part = deps.runContext.currentPart;
  if (!part) {
    throw new Error("createSubmitPartLayoutTool requires runContext.currentPart to be set");
  }

  const schema = buildSubmitPartLayoutSchema(part);

  return tool(
    async (args: z.infer<typeof schema>) =>
      JSON.stringify(executeSubmitPartLayout(args, deps)),
    {
      name: "submit_part_layout",
      description: `Submit ONLY the current part's section node. partId must be "${part.partId}". sectionNode.id must be "${part.nestedSectionId ?? part.sectionId}". Stat card rows 1–4 inside each card subgrid.`,
      schema,
    }
  );
}
