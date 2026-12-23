import type { LayoutNode } from "../../../agents/layoutCompiler/types/layoutDocument.types";

export type TreeWalkContext = {
  parentCols: number;
  parentRows: number;
  path: string;
  iconPrefix?: string | null;
};

export function walkLayoutTree(
  node: LayoutNode,
  ctx: TreeWalkContext,
  visit: (node: LayoutNode, ctx: TreeWalkContext) => void
): void {
  const nodePath = ctx.path ? `${ctx.path}/${node.id}` : node.id;
  visit(node, { ...ctx, path: nodePath });

  if (node.type === "component") return;

  let subCols = ctx.parentCols;
  let subRows = ctx.parentRows;

  if (node.type === "card" || node.type === "frame") {
    subCols = node.grid?.colSpan ?? ctx.parentCols;
    subRows = node.grid?.rowSpan ?? ctx.parentRows;
  } else if (node.type === "section" || node.type === "stack") {
    subCols = node.subgrid?.columns ?? ctx.parentCols;
    subRows = node.subgrid?.rows ?? ctx.parentRows;
  }

  for (const child of node.children ?? []) {
    walkLayoutTree(child, { ...ctx, path: nodePath, parentCols: subCols, parentRows: subRows }, visit);
  }
}
