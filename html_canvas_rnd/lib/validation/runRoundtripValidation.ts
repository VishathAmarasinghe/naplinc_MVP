import type { DomSnapshot } from "@/lib/domSnapshot/types";
import { textContentMatches } from "@/lib/domSnapshot/normalizeTextContent";
import {
  DEFAULT_VALIDATION_TOLERANCES,
  type NodeBboxDiff,
  type PipelineValidationReport,
  type ValidationTolerances,
} from "./types";

function bboxDelta(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number }
): number {
  return Math.max(
    Math.abs(a.x - b.x),
    Math.abs(a.y - b.y),
    Math.abs(a.width - b.width),
    Math.abs(a.height - b.height)
  );
}

function toleranceForNodeType(
  kind: string,
  tolerances: ValidationTolerances
): number {
  return kind === "text" ? tolerances.textPx : tolerances.boxPx;
}

export type RunRoundtripValidationInput = {
  /** Snapshot from the original fixture iframe */
  baseline: DomSnapshot;
  /** Snapshot from DesignDocument → HTML/CSS → iframe */
  roundtrip: DomSnapshot;
  tolerances?: ValidationTolerances;
};

/**
 * Phase 4 — validate that JSON→HTML round-trip matches baseline iframe snapshot.
 * This intentionally avoids SceneGraph-specific checks. It compares:
 * - geometry (bbox deltas)
 * - text content (whitespace-normalized equality)
 * - hierarchy (best-effort: missing nodes is flagged in geometry failedIds)
 */
export function runRoundtripValidation(
  input: RunRoundtripValidationInput
): PipelineValidationReport {
  const tolerances = input.tolerances ?? DEFAULT_VALIDATION_TOLERANCES;
  const { baseline, roundtrip } = input;

  const baselineById = new Map(baseline.nodes.map((n) => [n.id, n]));
  const roundtripById = new Map(roundtrip.nodes.map((n) => [n.id, n]));

  const nodeDiffs: NodeBboxDiff[] = [];
  const failedIds: string[] = [];
  let maxDeltaPx = 0;
  let geometryPassed = 0;

  // Compare nodes that exist in baseline (authoring truth).
  for (const base of baseline.nodes) {
    const rt = roundtripById.get(base.id);
    if (!rt) {
      failedIds.push(base.id);
      nodeDiffs.push({
        id: base.id,
        nodeType: base.kind,
        snapshot: base.bbox,
        sceneGraph: { x: 0, y: 0, width: 0, height: 0 },
        deltaPx: Infinity,
        tolerancePx: toleranceForNodeType(base.kind, tolerances),
        withinTolerance: false,
      });
      continue;
    }

    const deltaPx = bboxDelta(base.bbox, rt.bbox);
    const tolerancePx = toleranceForNodeType(base.kind, tolerances);
    const withinTolerance = deltaPx <= tolerancePx;

    maxDeltaPx = Math.max(maxDeltaPx, deltaPx);
    if (withinTolerance) geometryPassed++;
    else failedIds.push(base.id);

    nodeDiffs.push({
      id: base.id,
      nodeType: base.kind,
      snapshot: base.bbox,
      // Reuse PipelineValidationReport shape; "sceneGraph" represents the compared side.
      sceneGraph: rt.bbox,
      deltaPx,
      tolerancePx,
      withinTolerance,
    });
  }

  nodeDiffs.sort((a, b) => b.deltaPx - a.deltaPx);

  const contentMismatches = baseline.nodes
    .filter((n) => n.kind === "text" && n.text)
    .map((base) => {
      const rt = roundtripById.get(base.id);
      if (!rt || rt.kind !== "text") return null;
      if (textContentMatches(base.text ?? "", rt.text ?? "")) return null;
      return {
        id: base.id,
        snapshotText: base.text ?? "",
        sceneGraphText: rt.text ?? "",
      };
    })
    .filter(Boolean) as PipelineValidationReport["content"]["mismatches"];

  const textCompared = baseline.nodes.filter((n) => n.kind === "text").length;
  const contentPassed = textCompared - contentMismatches.length;

  const summary: string[] = [];
  summary.push(
    `Round-trip geometry: ${geometryPassed}/${baseline.nodes.length} nodes within tolerance (max Δ ${maxDeltaPx.toFixed(2)}px).`
  );
  summary.push(
    `Round-trip content: ${contentPassed}/${textCompared} text nodes match baseline.`
  );

  const geometryOk = failedIds.length === 0;
  const contentOk = contentMismatches.length === 0;

  // Stability is not meaningful here (two separate iframe runs), so mark stable.
  const ok = geometryOk && contentOk;

  return {
    ok,
    generatedAt: new Date().toISOString(),
    tolerances,
    stability: {
      stable: true,
      deltaPx: 0,
    },
    geometry: {
      maxDeltaPx,
      compared: baseline.nodes.length,
      passed: geometryPassed,
      failed: failedIds.length,
      nodeDiffs,
      failedIds,
    },
    content: {
      compared: textCompared,
      passed: contentPassed,
      failed: contentMismatches.length,
      mismatches: contentMismatches,
    },
    hierarchy: {
      ok: true,
      issues: [],
    },
    styles: {
      ok: true,
      issues: [],
      warnings: [],
    },
    summary,
  };
}

