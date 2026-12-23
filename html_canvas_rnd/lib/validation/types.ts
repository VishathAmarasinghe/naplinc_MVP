import type { ArtboardBBox } from "@/lib/htmlLayoutEngine/types";

export type ValidationTolerances = {
  /** Max bbox delta for frame/shape/group/image nodes */
  boxPx: number;
  /** Max bbox delta for text nodes */
  textPx: number;
  /** Post-stabilization layout drift limit */
  stabilityPx: number;
};

export const DEFAULT_VALIDATION_TOLERANCES: ValidationTolerances = {
  boxPx: 1,
  textPx: 2,
  stabilityPx: 0.5,
};

export type NodeBboxDiff = {
  id: string;
  nodeType: string;
  snapshot: ArtboardBBox;
  sceneGraph: ArtboardBBox;
  deltaPx: number;
  tolerancePx: number;
  withinTolerance: boolean;
};

export type TextContentDiff = {
  id: string;
  snapshotText: string;
  sceneGraphText: string;
};

export type PipelineValidationReport = {
  ok: boolean;
  generatedAt: string;
  tolerances: ValidationTolerances;
  stability: {
    stable: boolean;
    deltaPx: number;
  };
  geometry: {
    maxDeltaPx: number;
    compared: number;
    passed: number;
    failed: number;
    nodeDiffs: NodeBboxDiff[];
    failedIds: string[];
  };
  content: {
    compared: number;
    passed: number;
    failed: number;
    mismatches: TextContentDiff[];
  };
  hierarchy: {
    ok: boolean;
    issues: string[];
  };
  styles: {
    ok: boolean;
    issues: string[];
    warnings: string[];
  };
  summary: string[];
};
