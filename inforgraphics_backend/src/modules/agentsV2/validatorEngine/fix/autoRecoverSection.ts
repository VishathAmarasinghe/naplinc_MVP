import { sanitizeLayoutNode } from "../../../agents/layoutCompiler/lib/sanitizeLayoutNode";
import type { LayoutNode } from "../../../agents/layoutCompiler/types/layoutDocument.types";
import type { ValidationError, ValidationFix, ValidationResult } from "../types";
import { suggestClampSpan } from "./suggestFixes";
import { validateLayoutDocument } from "../validateLayoutDocument";

function walkAndClamp(node: LayoutNode, parentRows: number, parentCols: number): LayoutNode {
  const out = { ...node };
  if (out.grid) {
    out.grid = {
      ...out.grid,
      colSpan: Math.min(out.grid.colSpan, parentCols - out.grid.colStart + 1),
      rowSpan: suggestClampSpan(out.grid.rowStart, out.grid.rowSpan, parentRows),
    };
  }

  let subCols = parentCols;
  let subRows = parentRows;
  if (out.type === "card" || out.type === "frame") {
    subCols = out.grid?.colSpan ?? parentCols;
    subRows = out.grid?.rowSpan ?? parentRows;
  } else if (out.subgrid) {
    subCols = out.subgrid.columns;
    subRows = out.subgrid.rows;
  }

  if (out.children?.length) {
    out.children = out.children.map((c) => walkAndClamp(c, subRows, subCols));
  }
  return out;
}

export function autoRecoverSection(
  sectionNode: LayoutNode,
  context: {
    subgrid: { columns: number; rows: number };
    iconPrefix?: string;
    layoutPatternId?: string;
    sectionId?: string;
  }
): { node: LayoutNode; appliedFixes: ValidationFix[] } {
  const appliedFixes: ValidationFix[] = [];
  let node = sanitizeLayoutNode(sectionNode as unknown as Record<string, unknown>);

  const before = validateLayoutDocument({
    document: node,
    mode: "section",
    context: {
      sectionId: context.sectionId,
      subgrid: context.subgrid,
      iconPrefix: context.iconPrefix,
      layoutPatternId: context.layoutPatternId,
    },
  });

  if (before.valid) {
    return { node, appliedFixes };
  }

  node = walkAndClamp(node, context.subgrid.rows, context.subgrid.columns);

  for (const err of before.errors) {
    if (err.code === "GRID_OVERFLOW") {
      appliedFixes.push({
        type: "CLAMP_SPAN",
        path: err.path,
        reason: "auto-clamped grid span to parent bounds",
      });
    }
    if (err.code === "SCHEMA_INVALID" || err.code === "MISSING_FIELD") {
      appliedFixes.push({
        type: "SANITIZE",
        path: err.path,
        reason: "sanitized node metadata",
      });
    }
  }

  return { node, appliedFixes };
}

export function formatValidationErrors(result: ValidationResult): string[] {
  return result.errors.map((e) => `${e.path}: ${e.message}`);
}

export function errorsForRetry(result: ValidationResult): string[] {
  return result.errors.map((e) => `[${e.code}] ${e.path}: ${e.message}`);
}
