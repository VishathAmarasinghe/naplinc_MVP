import type { SceneGraph, SceneGraphNode } from "./types";

function roundPx(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/**
 * Module 5 — ensure all nodes use frozen absolute design-space coordinates.
 * Coordinates are already absolute from the DOM snapshot; this normalizes precision
 * and strips any non-frozen layout hints for downstream renderers.
 */
export function freezeSceneGraph(graph: SceneGraph): SceneGraph {
  const nodes: SceneGraphNode[] = graph.nodes.map((node) => ({
    ...node,
    x: roundPx(node.x),
    y: roundPx(node.y),
    width: roundPx(node.width),
    height: roundPx(node.height),
    rotation: roundPx(node.rotation),
  }));

  return {
    ...graph,
    document: {
      ...graph.document,
      width: roundPx(graph.document.width),
      height: roundPx(graph.document.height),
    },
    nodes,
  };
}
