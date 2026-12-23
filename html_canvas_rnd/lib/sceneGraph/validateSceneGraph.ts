import type { DomSnapshot } from "@/lib/domSnapshot/types";
import type { SceneGraph } from "./types";

export type SceneGraphValidation = {
  ok: boolean;
  nodeCount: number;
  snapshotNodeCount: number;
  maxBboxDeltaPx: number;
  mismatches: { id: string; deltaPx: number }[];
  issues: string[];
};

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

export function validateSceneGraphAgainstSnapshot(
  graph: SceneGraph,
  snapshot: DomSnapshot,
  tolerancePx = 1
): SceneGraphValidation {
  const issues: string[] = [];
  const mismatches: { id: string; deltaPx: number }[] = [];
  let maxBboxDeltaPx = 0;

  const snapshotById = new Map(snapshot.nodes.map((n) => [n.id, n]));
  const graphById = new Map(graph.nodes.map((n) => [n.id, n]));

  if (graph.nodes.length !== snapshot.nodes.length) {
    issues.push(
      `Node count mismatch: scene graph ${graph.nodes.length} vs snapshot ${snapshot.nodes.length}`
    );
  }

  for (const snap of snapshot.nodes) {
    const scene = graphById.get(snap.id);
    if (!scene) {
      issues.push(`Missing scene graph node for snapshot id "${snap.id}"`);
      continue;
    }

    const delta = bboxDelta(snap.bbox, scene);
    maxBboxDeltaPx = Math.max(maxBboxDeltaPx, delta);
    if (delta > tolerancePx) {
      mismatches.push({ id: snap.id, deltaPx: delta });
    }

    const childSet = new Set(scene.children ?? []);
    for (const childId of snap.childrenIds) {
      if (!childSet.has(childId)) {
        issues.push(`Node "${snap.id}" missing child "${childId}" in scene graph`);
      }
    }
  }

  for (const id of graphById.keys()) {
    if (!snapshotById.has(id)) {
      issues.push(`Extra scene graph node "${id}" not in snapshot`);
    }
  }

  const textNodes = graph.nodes.filter((n) => n.type === "text");
  for (const t of textNodes) {
    const hasHighlight = Boolean(t.style?.background);
    const hasBoxFill = Boolean(t.fills?.length);
    if (!t.content?.trim() && !hasHighlight && !hasBoxFill) {
      issues.push(`Text node "${t.id}" has empty content`);
    }
    if (!t.style) issues.push(`Text node "${t.id}" missing style`);
  }

  return {
    ok: issues.length === 0 && mismatches.length === 0,
    nodeCount: graph.nodes.length,
    snapshotNodeCount: snapshot.nodes.length,
    maxBboxDeltaPx,
    mismatches,
    issues,
  };
}
