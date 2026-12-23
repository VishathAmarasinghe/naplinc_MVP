import type { ValidationError, ValidationFix } from "../types";
import { placementEnd } from "../lib/occupancyGrid";

export function suggestFixes(errors: ValidationError[]): ValidationFix[] {
  const fixes: ValidationFix[] = [];

  for (const err of errors) {
    if (err.code === "OVERLAP") {
      fixes.push({
        type: "SHIFT_DOWN",
        path: err.path,
        reason: err.message,
        suggestedRowStart: undefined,
      });
    }

    if (err.code === "GRID_OVERFLOW" && err.details?.includes("rowSpan")) {
      fixes.push({
        type: "CLAMP_SPAN",
        path: err.path,
        reason: err.message,
      });
    }

    if (err.code === "INVALID_ICON") {
      fixes.push({
        type: "REMAP_ICON",
        path: err.path,
        reason: err.message,
      });
    }

    if (err.code === "SCHEMA_INVALID" || err.code === "MISSING_FIELD") {
      fixes.push({
        type: "SANITIZE",
        path: err.path,
        reason: err.message,
      });
    }
  }

  return fixes;
}

export function suggestClampSpan(
  rowStart: number,
  rowSpan: number,
  parentRows: number
): number {
  const maxSpan = Math.max(1, parentRows - rowStart + 1);
  return Math.min(rowSpan, maxSpan);
}

export function suggestShiftDown(rowStart: number, rowSpan: number, parentRows: number): number {
  const end = placementEnd({ colStart: 1, colSpan: 1, rowStart, rowSpan }).rowEnd;
  if (end <= parentRows) return rowStart;
  return Math.max(1, parentRows - rowSpan + 1);
}
