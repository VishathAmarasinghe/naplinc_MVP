import type { LayoutNode } from "../../../agents/layoutCompiler/types/layoutDocument.types";
import type { ValidationError } from "../types";
import { placementEnd } from "../lib/occupancyGrid";
import { walkLayoutTree } from "../lib/treeWalker";

export function validateGridConstraints(
  root: LayoutNode,
  options: { maxRootRows?: number; iconPrefix?: string | null }
): { errors: ValidationError[]; warnings: ValidationError[] } {
  const errors: ValidationError[] = [];
  const warnings: ValidationError[] = [];
  const maxRootRows = options.maxRootRows ?? 24;

  if (root.type === "stack") {
    if (!root.subgrid) {
      errors.push({
        code: "MISSING_FIELD",
        path: "root",
        message: "root must define subgrid",
        severity: "critical",
      });
      return { errors, warnings };
    }

    let cursor = 1;
    for (const section of root.children ?? []) {
      if (section.type !== "section") continue;
      if (section.grid && section.grid.rowStart !== cursor) {
        warnings.push({
          code: "GRID_OVERFLOW",
          path: section.id,
          message: `expected rowStart ${cursor}, got ${section.grid.rowStart}`,
          severity: "warning",
        });
      }
      if (section.grid) cursor += section.grid.rowSpan;
    }
    if (cursor - 1 > maxRootRows) {
      errors.push({
        code: "GRID_OVERFLOW",
        path: "root",
        message: `Top-level sections consume ${cursor - 1} rows; max is ${maxRootRows}`,
        severity: "critical",
      });
    }
  }

  walkLayoutTree(
    root,
    {
      parentCols: root.subgrid?.columns ?? 12,
      parentRows: root.subgrid?.rows ?? maxRootRows,
      path: "",
      iconPrefix: options.iconPrefix,
    },
    (node, ctx) => {
      if (!node.grid) {
        if (node.type === "component" || node.type === "card" || node.type === "section") {
          errors.push({
            code: "MISSING_FIELD",
            path: ctx.path,
            message: `${node.type} missing grid`,
            severity: "critical",
          });
        }
        return;
      }

      const { colEnd, rowEnd } = placementEnd(node.grid);
      if (node.grid.colStart < 1 || node.grid.rowStart < 1) {
        errors.push({
          code: "GRID_OVERFLOW",
          path: ctx.path,
          message: "grid indices must be 1-based",
          severity: "critical",
        });
      }
      if (colEnd > ctx.parentCols) {
        errors.push({
          code: "GRID_OVERFLOW",
          path: ctx.path,
          message: `colStart+colSpan-1 (${colEnd}) exceeds parent columns (${ctx.parentCols})`,
          severity: "critical",
          details: "colSpan exceeds grid width",
        });
      }
      if (rowEnd > ctx.parentRows) {
        errors.push({
          code: "GRID_OVERFLOW",
          path: ctx.path,
          message: `rowStart+rowSpan-1 (${rowEnd}) exceeds parent rows (${ctx.parentRows})`,
          severity: "critical",
          details: "rowSpan exceeds section height",
        });
      }

      if (node.type === "section" && node.subgrid && node.grid) {
        if (node.subgrid.rows !== node.grid.rowSpan) {
          warnings.push({
            code: "GRID_OVERFLOW",
            path: ctx.path,
            message: `subgrid.rows (${node.subgrid.rows}) differs from grid.rowSpan (${node.grid.rowSpan})`,
            severity: "warning",
          });
        }
      }
    }
  );

  return { errors, warnings };
}
