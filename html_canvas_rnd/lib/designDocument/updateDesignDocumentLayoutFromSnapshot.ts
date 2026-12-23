import type { DomSnapshot } from "@/lib/domSnapshot/types";
import type { DesignDocument, DesignLayoutBox, DesignNode } from "./types";

function roundPx(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function boxFromBbox(b: { x: number; y: number; width: number; height: number }): DesignLayoutBox {
  return {
    x: roundPx(b.x),
    y: roundPx(b.y),
    width: roundPx(b.width),
    height: roundPx(b.height),
  };
}

function relativeBox(childAbs: DesignLayoutBox, parentAbs: DesignLayoutBox): DesignLayoutBox {
  return {
    x: roundPx(childAbs.x - parentAbs.x),
    y: roundPx(childAbs.y - parentAbs.y),
    width: childAbs.width,
    height: childAbs.height,
  };
}

function updateNode(
  node: DesignNode,
  snapshotById: Map<string, { bbox: { x: number; y: number; width: number; height: number } }>,
  parentMeasuredAbs?: DesignLayoutBox
): DesignNode {
  const snap = snapshotById.get(node.id);
  const measuredAbs = snap ? boxFromBbox(snap.bbox) : node.measured;
  const layout = parentMeasuredAbs ? relativeBox(measuredAbs, parentMeasuredAbs) : measuredAbs;

  if (node.type === "frame" || node.type === "group") {
    return {
      ...node,
      measured: measuredAbs,
      layout,
      children: node.children.map((c) => updateNode(c, snapshotById, measuredAbs)),
    };
  }

  return {
    ...node,
    measured: measuredAbs,
    layout,
  };
}

export function updateDesignDocumentLayoutFromSnapshot(
  doc: DesignDocument,
  snapshot: DomSnapshot
): DesignDocument {
  const snapshotById = new Map(snapshot.nodes.map((n) => [n.id, n]));
  const rootSnap = snapshotById.get(snapshot.rootId);
  const rootAbs = rootSnap
    ? boxFromBbox(rootSnap.bbox)
    : boxFromBbox({ x: 0, y: 0, width: snapshot.widthPx, height: snapshot.heightPx });

  return {
    ...doc,
    canvas: {
      ...doc.canvas,
      width: snapshot.widthPx,
      height: snapshot.heightPx,
    },
    nodes: doc.nodes.map((n) => updateNode(n, snapshotById, rootAbs)),
  };
}

