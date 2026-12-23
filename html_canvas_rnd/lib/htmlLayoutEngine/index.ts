export { buildIframeSrcdoc, getCanvasRootId } from "./buildIframeSrcdoc";
export { loadIframeSrcdoc } from "./loadIframeSrcdoc";
export { probeElementsWithDataId } from "./probeElements";
export { runHtmlLayoutEngine, disposeHtmlLayoutResult } from "./runHtmlLayoutEngine";
export { normalizeBbox, waitForLayoutStable } from "./waitForLayoutStable";
export type {
  ArtboardBBox,
  HtmlLayoutEngineOptions,
  HtmlLayoutInput,
  HtmlLayoutResult,
  NormalizedElementProbe,
} from "./types";

export {
  snapshotDom,
  validateDomSnapshot,
  probesFromSnapshot,
} from "@/lib/domSnapshot";
export type {
  DomSnapshot,
  DomSnapshotNode,
  SnapshotValidation,
} from "@/lib/domSnapshot";

export { exportDesignDocumentFromSnapshot } from "@/lib/designDocument";
export type { DesignDocument } from "@/lib/designDocument";

export {
  buildSceneGraphFromSnapshot,
  validateSceneGraphAgainstSnapshot,
} from "@/lib/sceneGraph";
export type { SceneGraph, SceneGraphNode, SceneGraphValidation } from "@/lib/sceneGraph";

export {
  runPipelineValidation,
  measurePostStabilityDelta,
  DEFAULT_VALIDATION_TOLERANCES,
} from "@/lib/validation";
export type { PipelineValidationReport } from "@/lib/validation";
