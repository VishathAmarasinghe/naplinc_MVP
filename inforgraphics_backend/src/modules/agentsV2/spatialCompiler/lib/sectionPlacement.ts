import type { LayoutNode } from "../../../agents/layoutCompiler/types/layoutDocument.types";
import type { SectionCompilePayload } from "../input/planSectionCompileJobs";

/** Section compile + validation use a local 1-based row frame; canvas rowStart comes from the blueprint. */
export function normalizeSectionGridForValidation(
  sectionNode: LayoutNode
): LayoutNode {
  if (sectionNode.type !== "section" || !sectionNode.grid) {
    return sectionNode;
  }

  const rowSpan = sectionNode.grid.rowSpan;
  return {
    ...sectionNode,
    grid: {
      ...sectionNode.grid,
      rowStart: 1,
      rowSpan,
    },
    subgrid: sectionNode.subgrid
      ? { ...sectionNode.subgrid, rows: rowSpan }
      : { columns: 12, rows: rowSpan },
  };
}

/** Apply blueprint root zone placement when inserting into the canvas stack. */
export function applyRootPlacementToSection(
  sectionNode: LayoutNode,
  payload: SectionCompilePayload
): LayoutNode {
  if (payload.rootPlacement) {
    const { rowStart, rowSpan } = payload.rootPlacement;
    return {
      ...sectionNode,
      grid: {
        colStart: sectionNode.grid?.colStart ?? 1,
        colSpan: sectionNode.grid?.colSpan ?? 12,
        rowStart,
        rowSpan,
      },
      subgrid: {
        columns: sectionNode.subgrid?.columns ?? 12,
        rows: rowSpan,
      },
    };
  }

  return sectionNode;
}

export function finalizeSectionForCanvas(
  sectionNode: LayoutNode,
  payload: SectionCompilePayload
): LayoutNode {
  return applyRootPlacementToSection(
    normalizeSectionGridForValidation(sectionNode),
    payload
  );
}
