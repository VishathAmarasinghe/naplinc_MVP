import type { PlanEditPatchOp } from "./planEditChat.types";
import { applyAllowListedPatches } from "./planEditChat.patch";
import {
  normalizeSubmitPostPlanInput,
  submitPostPlanSchema,
} from "../agent2/postPlan.schema";
import { extractPostsArray } from "./planEditChat.patch";

export class NappyPlanChatDraftStore {
  draftFinal: Record<string, unknown>;

  draftStrategy: Record<string, unknown> | null;

  lastPatchSummary: string;

  lastPatchOps: PlanEditPatchOp[];

  lastChangedPaths: string[];

  lastValidationErrors: string[];

  constructor(snapshotFinal: Record<string, unknown>, snapshotStrategy: Record<string, unknown> | null) {
    this.draftFinal = JSON.parse(JSON.stringify(snapshotFinal)) as Record<string, unknown>;
    this.draftStrategy = snapshotStrategy
      ? (JSON.parse(JSON.stringify(snapshotStrategy)) as Record<string, unknown>)
      : null;
    this.lastPatchSummary = "";
    this.lastPatchOps = [];
    this.lastChangedPaths = [];
    this.lastValidationErrors = [];
  }

  applyPatches(ops: PlanEditPatchOp[], summary?: string): {
    changedPaths: string[];
    validationErrors: string[];
  } {
    const { nextFinal, nextStrategy, changedPaths } = applyAllowListedPatches(
      this.draftFinal,
      this.draftStrategy,
      ops
    );
    this.draftFinal = nextFinal;
    this.draftStrategy = nextStrategy;
    this.lastPatchOps = ops;
    if (summary?.trim()) this.lastPatchSummary = summary.trim();
    this.lastChangedPaths = changedPaths;
    const validationErrors = this.validateDraft();
    this.lastValidationErrors = validationErrors;
    return { changedPaths, validationErrors };
  }

  validateDraft(): string[] {
    const inner = extractPostsArray(this.draftFinal);
    if (!inner?.length) return ["VALIDATION: no posts in draft"];
    const normalized = normalizeSubmitPostPlanInput({ posts: inner });
    const parsed = submitPostPlanSchema.safeParse(normalized);
    if (!parsed.success) {
      return parsed.error.issues
        .map((e) => `${e.path.join(".")}: ${e.message}`)
        .slice(0, 12);
    }
    return [];
  }
}
