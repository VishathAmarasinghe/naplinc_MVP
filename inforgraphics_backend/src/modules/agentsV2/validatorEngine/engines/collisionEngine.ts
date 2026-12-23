import type { LayoutNode } from "../../../agents/layoutCompiler/types/layoutDocument.types";
import type { ValidationError } from "../types";
import { OccupancyGrid } from "../lib/occupancyGrid";

export function validateCollisions(root: LayoutNode): ValidationError[] {
  const errors: ValidationError[] = [];
  checkSiblingCollisions(root, root.subgrid?.columns ?? 12, root.subgrid?.rows ?? 24, "root", errors);
  return errors;
}

function checkSiblingCollisions(
  parent: LayoutNode,
  parentCols: number,
  parentRows: number,
  parentPath: string,
  errors: ValidationError[]
): void {
  const siblings = parent.children ?? [];
  const grid = new OccupancyGrid(parentCols, parentRows);

  for (const child of siblings) {
    if (!child.grid) continue;
    const childPath = `${parentPath}/${child.id}`;
    const check = grid.canPlace(child.grid, child.id);
    if (!check.ok && check.conflictWith) {
      errors.push({
        code: "OVERLAP",
        path: childPath,
        message: `overlaps with ${check.conflictWith}`,
        severity: "critical",
      });
    }
    grid.place(child.grid, child.id);
  }

  for (const child of siblings) {
    let subCols = parentCols;
    let subRows = parentRows;
    if (child.type === "card" || child.type === "frame") {
      subCols = child.grid?.colSpan ?? parentCols;
      subRows = child.grid?.rowSpan ?? parentRows;
    } else if (child.type === "section" || child.type === "stack") {
      subCols = child.subgrid?.columns ?? parentCols;
      subRows = child.subgrid?.rows ?? parentRows;
    }
  if (child.children?.length) {
      checkSiblingCollisions(child, subCols, subRows, `${parentPath}/${child.id}`, errors);
    }
  }
}
