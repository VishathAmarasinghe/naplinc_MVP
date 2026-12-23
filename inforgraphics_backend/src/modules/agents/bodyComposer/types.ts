import type { ContentPlan } from "../contentStrategist/schemas/contentPlan.schema";
import type { PostDesignSpec } from "./schemas/postDesignSpec.schema";

export const MAX_FINALIZE_POST_DESIGN_ATTEMPTS = 3;

export type BodyCellPreview = {
  templateId: string;
  slots: Record<string, unknown>;
  html: string;
};

export type BodyBandSelection = {
  templateId: string;
  slots: Record<string, unknown>;
};

export type BodyComposerRunContext = {
  contentPlan: ContentPlan;
  finalizeAttempts: number;
  finalizedSpec: PostDesignSpec | null;
  composedDocument: { html: string; css: string } | null;
  previewCache: Record<string, unknown>;
  /** Latest preview per body cell id (e.g. body_context_main, body_compare_left). */
  cellPreviews: Record<string, BodyCellPreview>;
  headerSelection: BodyBandSelection | null;
  footerSelection: BodyBandSelection | null;
};

export function createBodyComposerRunContext(
  contentPlan: ContentPlan
): BodyComposerRunContext {
  return {
    contentPlan,
    finalizeAttempts: 0,
    finalizedSpec: null,
    composedDocument: null,
    previewCache: {},
    cellPreviews: {},
    headerSelection: null,
    footerSelection: null,
  };
}
