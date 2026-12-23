import type { DomSnapshotNode } from "@/lib/domSnapshot/types";

function parseZIndex(value: string): number {
  if (value === "auto" || value === "") return 0;
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? n : 0;
}

/** Deterministic paint order: z-index then document order. */
export function sortNodesForZIndex(
  nodes: DomSnapshotNode[]
): DomSnapshotNode[] {
  const orderIndex = new Map(nodes.map((n, i) => [n.id, i]));

  return [...nodes].sort((a, b) => {
    const za = parseZIndex(a.computed.zIndex);
    const zb = parseZIndex(b.computed.zIndex);
    if (za !== zb) return za - zb;
    return (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0);
  });
}

export function assignZIndexToSceneNodes<T extends { id: string; zIndex: number }>(
  sortedIds: string[],
  nodes: T[]
): T[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return sortedIds.map((id, index) => {
    const node = byId.get(id)!;
    return { ...node, zIndex: index + 1 };
  });
}
