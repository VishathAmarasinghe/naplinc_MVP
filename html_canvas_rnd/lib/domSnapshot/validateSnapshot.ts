import type { DomSnapshot } from "./types";

export type SnapshotValidation = {
  ok: boolean;
  nodeCount: number;
  textNodeCount: number;
  withTypography: number;
  withBoxStyles: number;
  withTextContent: number;
  issues: string[];
};

export function validateDomSnapshot(snapshot: DomSnapshot): SnapshotValidation {
  const issues: string[] = [];
  let withTypography = 0;
  let withBoxStyles = 0;
  let withTextContent = 0;
  let textNodeCount = 0;

  for (const node of snapshot.nodes) {
    if (node.kind === "text") {
      textNodeCount++;
      if (node.text) withTextContent++;
      else issues.push(`Text node "${node.id}" has no text content`);
      if (node.computed.typography) withTypography++;
      else issues.push(`Text node "${node.id}" missing typography`);
    }

    if (node.kind === "container" && node.computed.box) {
      withBoxStyles++;
    }

    if (!node.bbox.width && !node.bbox.height) {
      issues.push(`Node "${node.id}" has zero-size bbox`);
    }
  }

  const containerNodes = snapshot.nodes.filter((n) => n.kind === "container");
  const containersWithVisuals = containerNodes.filter((n) => n.computed.box).length;

  if (containerNodes.length > 0 && containersWithVisuals === 0) {
    issues.push("No container nodes have box visual styles captured");
  }

  return {
    ok: issues.length === 0,
    nodeCount: snapshot.nodes.length,
    textNodeCount,
    withTypography,
    withBoxStyles: containersWithVisuals,
    withTextContent,
    issues,
  };
}
