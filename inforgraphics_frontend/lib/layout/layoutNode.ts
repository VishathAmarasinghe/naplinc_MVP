import type { GridPlacement, LayoutNode } from "@/types/layoutDocument";

export const LAYOUT_CONTAINER_TYPES = [
  "stack",
  "section",
  "row",
  "column",
  "grid",
  "frame",
  "card",
] as const;

export type LayoutContainerType = (typeof LAYOUT_CONTAINER_TYPES)[number];

export function isLayoutContainer(node: LayoutNode): boolean {
  return (LAYOUT_CONTAINER_TYPES as readonly string[]).includes(node.type);
}

export function validateGridPlacement(
  placement: GridPlacement,
  parentCols: number,
  parentRows: number,
  nodeId: string,
  warnings: string[]
): void {
  if (placement.colStart < 1 || placement.rowStart < 1) {
    warnings.push(`${nodeId}: grid start must be >= 1`);
  }
  const colEnd = placement.colStart + placement.colSpan - 1;
  const rowEnd = placement.rowStart + placement.rowSpan - 1;
  if (colEnd > parentCols) {
    warnings.push(
      `${nodeId}: column span exceeds parent grid (${colEnd} > ${parentCols})`
    );
  }
  if (rowEnd > parentRows) {
    warnings.push(
      `${nodeId}: row span exceeds parent grid (${rowEnd} > ${parentRows})`
    );
  }
}
