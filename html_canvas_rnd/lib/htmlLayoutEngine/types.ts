import type { CanvasPreset } from "@/lib/canvas/presets";
import type { DomSnapshot } from "@/lib/domSnapshot/types";
import type { SceneGraph } from "@/lib/sceneGraph/types";
import type { DesignDocument } from "@/lib/designDocument";
import type { PipelineValidationReport } from "@/lib/validation/types";

export type HtmlLayoutInput = {
  html: string;
  css: string;
  preset: CanvasPreset;
};

export type ArtboardBBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type NormalizedElementProbe = {
  id: string;
  tagName: string;
  type: string | null;
  bbox: ArtboardBBox;
};

export type HtmlLayoutResult = {
  preset: CanvasPreset;
  widthPx: number;
  heightPx: number;
  iframe: HTMLIFrameElement;
  canvasRoot: HTMLElement;
  document: Document;
  stabilizedAt: number;
  stabilizationMs: number;
  /** Module 3 — full DOM snapshot (geometry, styles, hierarchy) */
  snapshot: DomSnapshot;
  /** Module 4+5 — frozen scene graph (absolute layout) */
  sceneGraph: SceneGraph;
  /** Phase 2 — nested, layout-aware design document (tree + flex/grid metadata) */
  designDocument?: DesignDocument;
  /** Phase 4 — DesignDocument → HTML/CSS → iframe round-trip */
  designDocumentRoundtrip?: {
    html: string;
    css: string;
    snapshot: DomSnapshot;
    updatedDocument: DesignDocument;
    validationReport?: PipelineValidationReport;
  };
  /** Elements with data-id, coords relative to #rnd-canvas (derived from snapshot) */
  probes: NormalizedElementProbe[];
  /** Phase 5 — post-stabilization drift and full pipeline validation */
  postStabilityDeltaPx?: number;
  validationReport?: PipelineValidationReport;
};

export type HtmlLayoutEngineOptions = {
  /** When true, iframe stays in DOM but offscreen. When false, removed after run. */
  keepIframe?: boolean;
  /** Max frames to wait for bbox stability (0 disables stability polling). */
  stabilityMaxFrames?: number;
  stabilityEpsilonPx?: number;
};
