import type { LayoutNode } from "../types/layoutDocument.types";

export type GridValidationResult = {
  ok: boolean;
  errors: string[];
  warnings: string[];
};

type GridPlacement = {
  colStart: number;
  colSpan: number;
  rowStart: number;
  rowSpan: number;
};

function placementEnd(p: GridPlacement): { colEnd: number; rowEnd: number } {
  return {
    colEnd: p.colStart + p.colSpan - 1,
    rowEnd: p.rowStart + p.rowSpan - 1,
  };
}

function placementsOverlap(a: GridPlacement, b: GridPlacement): boolean {
  const ae = placementEnd(a);
  const be = placementEnd(b);
  const colOverlap = a.colStart <= be.colEnd && b.colStart <= ae.colEnd;
  const rowOverlap = a.rowStart <= be.rowEnd && b.rowStart <= ae.rowEnd;
  return colOverlap && rowOverlap;
}

function validatePlacement(
  placement: GridPlacement,
  parentCols: number,
  parentRows: number,
  nodeId: string,
  errors: string[]
): void {
  if (placement.colStart < 1 || placement.rowStart < 1) {
    errors.push(`${nodeId}: grid indices must be 1-based`);
  }
  const { colEnd, rowEnd } = placementEnd(placement);
  if (colEnd > parentCols) {
    errors.push(
      `${nodeId}: colStart+colSpan-1 (${colEnd}) exceeds parent columns (${parentCols})`
    );
  }
  if (rowEnd > parentRows) {
    errors.push(
      `${nodeId}: rowStart+rowSpan-1 (${rowEnd}) exceeds parent rows (${parentRows})`
    );
  }
}

function walkNode(
  node: LayoutNode,
  parentCols: number,
  parentRows: number,
  path: string,
  errors: string[],
  warnings: string[],
  iconPrefix: string | null
): void {
  const nodePath = path ? `${path}/${node.id}` : node.id;

  if (node.type === "component") {
    if (!node.grid) {
      errors.push(`${nodePath}: component missing grid`);
    } else {
      validatePlacement(node.grid, parentCols, parentRows, nodePath, errors);
    }
    const comp = node.component;
    if (!comp || typeof comp !== "object") {
      errors.push(`${nodePath}: component missing component payload`);
      return;
    }
    const kind = (comp as { kind?: string }).kind;
    if (kind === "text") {
      const content = (comp as { content?: unknown }).content;
      if (typeof content !== "string" || !content.trim()) {
        errors.push(`${nodePath}: text component requires non-empty content`);
      }
    }
    if (kind === "icon") {
      const icon = (comp as { icon?: { prefix?: string; name?: string } }).icon;
      if (!icon?.prefix || !icon?.name) {
        errors.push(`${nodePath}: icon component requires prefix and name`);
      } else if (iconPrefix && icon.prefix !== iconPrefix) {
        errors.push(
          `${nodePath}: icon prefix "${icon.prefix}" must match lock "${iconPrefix}"`
        );
      }
    }
    return;
  }

  if (node.type === "card" || node.type === "frame") {
    if (!node.grid) {
      errors.push(`${nodePath}: card missing grid`);
    } else {
      validatePlacement(node.grid, parentCols, parentRows, nodePath, errors);
    }
    if (!node.children?.length) {
      errors.push(`${nodePath}: card must have children`);
    }
    const cardRows = node.grid?.rowSpan ?? parentRows;
    const cardCols = node.grid?.colSpan ?? parentCols;
    const siblings = node.children ?? [];
    const grids: { id: string; grid: GridPlacement }[] = [];
    for (const child of siblings) {
      walkNode(child, cardCols, cardRows, nodePath, errors, warnings, iconPrefix);
      if (child.grid) grids.push({ id: child.id, grid: child.grid });
    }
    for (let i = 0; i < grids.length; i++) {
      for (let j = i + 1; j < grids.length; j++) {
        if (placementsOverlap(grids[i]!.grid, grids[j]!.grid)) {
          errors.push(
            `${nodePath}: overlapping siblings ${grids[i]!.id} and ${grids[j]!.id}`
          );
        }
      }
    }
    return;
  }

  if (node.type === "section" || node.type === "stack") {
    if (node.type === "section" && !node.grid) {
      errors.push(`${nodePath}: section missing grid`);
    } else if (node.grid) {
      validatePlacement(node.grid, parentCols, parentRows, nodePath, errors);
    }

    const subCols = node.subgrid?.columns ?? parentCols;
    const subRows = node.subgrid?.rows ?? parentRows;

    if (node.subgrid && node.grid && node.subgrid.rows !== node.grid.rowSpan) {
      warnings.push(
        `${nodePath}: subgrid.rows (${node.subgrid.rows}) differs from grid.rowSpan (${node.grid.rowSpan})`
      );
    }

    const siblings = node.children ?? [];
    const grids: { id: string; grid: GridPlacement }[] = [];
    for (const child of siblings) {
      walkNode(child, subCols, subRows, nodePath, errors, warnings, iconPrefix);
      if (child.grid) grids.push({ id: child.id, grid: child.grid });
    }
    for (let i = 0; i < grids.length; i++) {
      for (let j = i + 1; j < grids.length; j++) {
        if (placementsOverlap(grids[i]!.grid, grids[j]!.grid)) {
          errors.push(
            `${nodePath}: overlapping siblings ${grids[i]!.id} and ${grids[j]!.id}`
          );
        }
      }
    }
  }
}

/**
 * Validates grid bounds, overlaps, structure, and icon prefix lock.
 */
export function validateLayoutDocumentGrid(
  root: LayoutNode,
  options?: { iconPrefix?: string; maxRootRows?: number }
): GridValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const iconPrefix = options?.iconPrefix ?? null;
  const maxRootRows = options?.maxRootRows ?? 24;

  if (root.type !== "stack") {
    errors.push("root must be type stack");
    return { ok: false, errors, warnings };
  }

  if (!root.subgrid) {
    errors.push("root must define subgrid");
    return { ok: false, errors, warnings };
  }

  const rootCols = root.subgrid.columns;
  const rootRows = root.subgrid.rows;

  const topSections = root.children ?? [];
  for (const child of topSections) {
    if (child.type === "component") {
      errors.push("component nodes cannot be direct children of root");
    }
  }

  let cursor = 1;
  for (const section of topSections) {
    if (section.type !== "section") {
      warnings.push(`root child ${section.id} is not a section`);
      continue;
    }
    if (section.grid) {
      if (section.grid.rowStart !== cursor) {
        warnings.push(
          `${section.id}: expected rowStart ${cursor}, got ${section.grid.rowStart}`
        );
      }
      cursor += section.grid.rowSpan;
    }
  }

  if (cursor - 1 > maxRootRows) {
    errors.push(`Top-level sections consume ${cursor - 1} rows; max is ${maxRootRows}`);
  }

  walkNode(root, rootCols, rootRows, "", errors, warnings, iconPrefix);

  return { ok: errors.length === 0, errors, warnings };
}
