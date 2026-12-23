import type { DomSnapshot } from "@/lib/domSnapshot/types";
import type { SceneGraph } from "@/lib/sceneGraph/types";
import { validateSceneGraphAgainstSnapshot } from "@/lib/sceneGraph/validateSceneGraph";
import { textContentMatches } from "@/lib/domSnapshot/normalizeTextContent";
import { checkSceneGraphStyleFidelity } from "./checkStyleFidelity";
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
  type: string,
  tolerances: ValidationTolerances
): number {
  return type === "text" ? tolerances.textPx : tolerances.boxPx;
}

export type RunPipelineValidationInput = {
  snapshot: DomSnapshot;
  sceneGraph: SceneGraph;
  postStabilityDeltaPx: number;
  tolerances?: ValidationTolerances;
};

/**
 * Phase 5 — full pipeline validation: geometry, content, hierarchy, styles.
 */
export function runPipelineValidation(
  input: RunPipelineValidationInput
): PipelineValidationReport {
  const tolerances = input.tolerances ?? DEFAULT_VALIDATION_TOLERANCES;
  const { snapshot, sceneGraph, postStabilityDeltaPx } = input;

  const snapshotById = new Map(snapshot.nodes.map((n) => [n.id, n]));
  const graphById = new Map(sceneGraph.nodes.map((n) => [n.id, n]));

  const nodeDiffs: NodeBboxDiff[] = [];
  const failedIds: string[] = [];
  let maxDeltaPx = 0;
  let geometryPassed = 0;

  for (const snap of snapshot.nodes) {
    const scene = graphById.get(snap.id);
    if (!scene) continue;

    const deltaPx = bboxDelta(snap.bbox, scene);
    const tolerancePx = toleranceForNodeType(scene.type, tolerances);
    const withinTolerance = deltaPx <= tolerancePx;

    maxDeltaPx = Math.max(maxDeltaPx, deltaPx);
    if (withinTolerance) geometryPassed++;
    else failedIds.push(snap.id);

    nodeDiffs.push({
      id: snap.id,
      nodeType: scene.type,
      snapshot: snap.bbox,
      sceneGraph: {
        x: scene.x,
        y: scene.y,
        width: scene.width,
        height: scene.height,
      },
      deltaPx,
      tolerancePx,
      withinTolerance,
    });
  }

  nodeDiffs.sort((a, b) => b.deltaPx - a.deltaPx);

  const hierarchyValidation = validateSceneGraphAgainstSnapshot(
    sceneGraph,
    snapshot,
    Math.max(tolerances.boxPx, tolerances.textPx)
  );

  const contentMismatches = snapshot.nodes
    .filter((n) => n.kind === "text" && n.text)
    .map((snap) => {
      const scene = graphById.get(snap.id);
      if (!scene || scene.type !== "text") return null;
      if (textContentMatches(snap.text ?? "", scene.content ?? "")) return null;
      return {
        id: snap.id,
        snapshotText: snap.text ?? "",
        sceneGraphText: scene.content ?? "",
      };
    })
    .filter(Boolean) as PipelineValidationReport["content"]["mismatches"];

  const textCompared = snapshot.nodes.filter((n) => n.kind === "text").length;
  const contentPassed = textCompared - contentMismatches.length;

  const styleCheck = checkSceneGraphStyleFidelity(sceneGraph);

  const stabilityStable = postStabilityDeltaPx <= tolerances.stabilityPx;

  const summary: string[] = [];
  if (stabilityStable) {
    summary.push(`Layout stable (Δ ${postStabilityDeltaPx.toFixed(2)}px).`);
  } else {
    summary.push(
      `Layout unstable after stabilization (Δ ${postStabilityDeltaPx.toFixed(2)}px).`
    );
  }
  summary.push(
    `Geometry: ${geometryPassed}/${snapshot.nodes.length} nodes within tolerance (max Δ ${maxDeltaPx.toFixed(2)}px).`
  );
  summary.push(
    `Content: ${contentPassed}/${textCompared} text nodes match snapshot.`
  );
  if (styleCheck.warnings.length) {
    summary.push(`${styleCheck.warnings.length} style warning(s).`);
  }
  if (!hierarchyValidation.ok) {
    summary.push(`${hierarchyValidation.issues.length} hierarchy issue(s).`);
  }

  const geometryOk = failedIds.length === 0;
  const contentOk = contentMismatches.length === 0;
  const hierarchyOk = hierarchyValidation.issues.length === 0;

  const ok =
    stabilityStable &&
    geometryOk &&
    contentOk &&
    hierarchyOk &&
    styleCheck.ok;

  return {
    ok,
    generatedAt: new Date().toISOString(),
    tolerances,
    stability: {
      stable: stabilityStable,
      deltaPx: postStabilityDeltaPx,
    },
    geometry: {
      maxDeltaPx,
      compared: snapshot.nodes.length,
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
      ok: hierarchyOk,
      issues: hierarchyValidation.issues,
    },
    styles: styleCheck,
    summary,
  };
}
