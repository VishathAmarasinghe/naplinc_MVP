import type { LayoutNode } from "../../../agents/layoutCompiler/types/layoutDocument.types";
import type { LayoutPatch } from "../../patchEngine/schemas/layoutPatch.schema";
import type { SectionCompilePayload } from "../input/planSectionCompileJobs";

export type SectionCompilerStreamEmit = (event: {
  type: string;
  [key: string]: unknown;
}) => void;

export type SectionCompilerToolContext = {
  payload: SectionCompilePayload;
  emit?: SectionCompilerStreamEmit;
  submittedSectionNode: LayoutNode | null;
  pendingPatches: LayoutPatch[];
  lastValidationErrors: string[];
  submitAttempts: number;
};

export type SectionCompilerAgentDeps = {
  toolContext: SectionCompilerToolContext;
};

export function createSectionCompilerToolContext(
  payload: SectionCompilePayload,
  emit?: SectionCompilerStreamEmit
): SectionCompilerToolContext {
  return {
    payload,
    emit,
    submittedSectionNode: null,
    pendingPatches: [],
    lastValidationErrors: [],
    submitAttempts: 0,
  };
}

export function createSectionCompilerAgentDeps(
  toolContext: SectionCompilerToolContext
): SectionCompilerAgentDeps {
  return { toolContext };
}
