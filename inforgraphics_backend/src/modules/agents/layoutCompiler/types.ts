import type { z } from "zod";
import type { StrategistHandoff } from "../contentStrategist/types";
import type { HandoffIconRef } from "./lib/handoffIcons";
import type { layoutCompilerRunInputSchema } from "./schemas/layoutCompilerInput.schema";
import type { layoutDocumentSchema } from "./schemas/layoutDocument.schema";
import type { LayoutNode } from "./types/layoutDocument.types";
import type { LlmLayoutPart } from "./lib/partPlan";

export type LayoutDocument = z.infer<typeof layoutDocumentSchema>;
export type { LayoutNode } from "./types/layoutDocument.types";
export type LayoutCompilerRunInput = z.infer<typeof layoutCompilerRunInputSchema>;
export type { StrategistHandoff };

export type ResolvedHandoffIcons = {
  prefix: string;
  icons: HandoffIconRef[];
  message: string;
};

export type LayoutCompilerRunContext = {
  handoff: StrategistHandoff;
  layoutDocument: LayoutDocument;
  completedPartIds: string[];
  currentPart: LlmLayoutPart | null;
  pendingNested: Record<string, LayoutNode>;
  partAttempts: Record<string, number>;
  lastPartErrors: string[] | null;
  chatSummary: string | null;
  validateAttempts: number;
  resolvedIcons: ResolvedHandoffIcons | null;
};

export const MAX_LAYOUT_VALIDATE_ATTEMPTS = 4;
export const MAX_PART_SUBMIT_ATTEMPTS = 3;
export const MAX_PART_AGENT_RETRIES = 2;
export const PART_AGENT_RECURSION_LIMIT = 12;

export function createLayoutCompilerRunContext(
  handoff: StrategistHandoff,
  layoutDocument: LayoutDocument
): LayoutCompilerRunContext {
  return {
    handoff,
    layoutDocument,
    completedPartIds: [],
    currentPart: null,
    pendingNested: {},
    partAttempts: {},
    lastPartErrors: null,
    chatSummary: null,
    validateAttempts: 0,
    resolvedIcons: null,
  };
}
