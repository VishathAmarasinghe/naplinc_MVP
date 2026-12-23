import { env } from "../../../../config/env";
import type { LayoutNode } from "../../../agents/layoutCompiler/types/layoutDocument.types";
import type { SectionCompileJob, SectionCompilePayload } from "../input/planSectionCompileJobs";
import type { LayoutPatch } from "../../patchEngine/schemas/layoutPatch.schema";
import { compileSectionFallback } from "../lib/deterministic/compileSectionFallback";
import {
  mergeNestedChildrenIntoSection,
  sectionNodeToInsertPatch,
} from "../lib/patchFromSection";
import {
  validateAndRecoverSection,
  errorsForRetry,
} from "../lib/sectionValidator";
import { finalizeSectionForCanvas } from "../lib/sectionPlacement";
import {
  createSectionCompilerAgent,
  invokeSectionCompilerAgent,
} from "./createSectionCompilerAgent";
import type { SectionCompilerStreamEmit } from "./sectionCompilerToolContext";

export type SectionCompileResult = {
  sectionNode: LayoutNode;
  patch: LayoutPatch;
  usedFallback: boolean;
  recovered?: boolean;
  skipPatch?: boolean;
};

export async function runSectionCompilerWorker(params: {
  payload: SectionCompilePayload;
  job?: SectionCompileJob;
  pendingNested?: LayoutNode[];
  useLlm?: boolean;
  emit?: SectionCompilerStreamEmit;
  requestId?: string;
}): Promise<SectionCompileResult> {
  const useLlm = params.useLlm === true && Boolean(env.OPENAI_API_KEY);
  const maxRetries = env.MAX_SECTION_COMPILE_RETRIES;

  if (useLlm) {
    let lastErrors: string[] = params.payload.retryErrors ?? [];
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      const payload: SectionCompilePayload = {
        ...params.payload,
        retryErrors: attempt > 0 ? lastErrors : params.payload.retryErrors,
      };

      try {
        const bundle = createSectionCompilerAgent({
          payload,
          emit: params.emit,
          requestId: params.requestId,
        });
        const ctx = await invokeSectionCompilerAgent(bundle);
        if (ctx.submittedSectionNode) {
          const checked = validateAndRecoverSection(ctx.submittedSectionNode, payload);
          if (checked.validation.valid) {
            let node = checked.node;
            if (params.job?.kind === "root_section" && params.pendingNested?.length) {
              node = mergeNestedChildrenIntoSection(node, params.pendingNested);
            }
            const canvasNode = finalizeSectionForCanvas(node, payload);
            if (params.job?.kind === "nested_section") {
              return {
                sectionNode: canvasNode,
                patch: sectionNodeToInsertPatch(canvasNode, params.job),
                usedFallback: false,
                recovered: checked.recovered,
                skipPatch: true,
              };
            }
            return {
              sectionNode: canvasNode,
              patch: sectionNodeToInsertPatch(canvasNode, params.job),
              usedFallback: false,
              recovered: checked.recovered,
            };
          }
          lastErrors = errorsForRetry(checked.validation);
        } else {
          lastErrors = ctx.lastValidationErrors;
        }
      } catch {
        // retry
      }
    }
  }

  let sectionNode = compileSectionFallback(params.payload);
  const checked = validateAndRecoverSection(sectionNode, params.payload);
  sectionNode = checked.node;

  if (params.job?.kind === "root_section" && params.pendingNested?.length) {
    sectionNode = mergeNestedChildrenIntoSection(sectionNode, params.pendingNested);
  }

  const canvasNode = finalizeSectionForCanvas(sectionNode, params.payload);

  if (params.job?.kind === "nested_section") {
    return {
      sectionNode: canvasNode,
      patch: sectionNodeToInsertPatch(canvasNode, params.job),
      usedFallback: true,
      recovered: checked.recovered,
      skipPatch: true,
    };
  }

  return {
    sectionNode: canvasNode,
    patch: sectionNodeToInsertPatch(canvasNode, params.job),
    usedFallback: true,
    recovered: checked.recovered,
  };
}
