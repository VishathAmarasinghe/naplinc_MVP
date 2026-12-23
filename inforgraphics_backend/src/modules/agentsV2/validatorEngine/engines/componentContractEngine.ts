import type { LayoutNode } from "../../../agents/layoutCompiler/types/layoutDocument.types";
import type { ValidationError } from "../types";
import { walkLayoutTree } from "../lib/treeWalker";

export function validateComponentContracts(
  root: LayoutNode,
  layoutPatternId?: string
): ValidationError[] {
  const errors: ValidationError[] = [];
  const checkStats =
    layoutPatternId === "stats_row_cards" ||
    layoutPatternId === "hero_title_subtitle_stats";

  walkLayoutTree(
    root,
    {
      parentCols: root.subgrid?.columns ?? 12,
      parentRows: root.subgrid?.rows ?? 24,
      path: "",
    },
    (node, ctx) => {
      if (node.type !== "card") return;
      const semantic = (node.card as { semantic?: string } | undefined)?.semantic;
      if (semantic !== "statistic" && !checkStats) return;

      if (semantic === "statistic" || checkStats) {
        validateStatCard(node, ctx.path, errors);
      }
    }
  );

  return errors;
}

function validateStatCard(node: LayoutNode, path: string, errors: ValidationError[]): void {
  const children = node.children ?? [];
  const icon = children.find(
    (c) => c.type === "component" && (c.component as { kind?: string })?.kind === "icon"
  );
  const value = children.find(
    (c) =>
      c.type === "component" &&
      (c.component as { kind?: string; role?: string })?.kind === "text" &&
      (c.component as { role?: string }).role === "stat"
  );
  const label = children.find(
    (c) =>
      c.type === "component" &&
      (c.component as { kind?: string; role?: string })?.kind === "text" &&
      (c.component as { role?: string }).role === "label"
  );

  if (!icon) {
    errors.push({
      code: "CARD_STRUCTURE_INVALID",
      path,
      message: "stat card missing icon child",
      severity: "critical",
    });
  }
  if (!value) {
    errors.push({
      code: "CARD_STRUCTURE_INVALID",
      path,
      message: "stat card missing stat value child",
      severity: "critical",
    });
  }
  if (!label) {
    errors.push({
      code: "CARD_STRUCTURE_INVALID",
      path,
      message: "stat card missing label child",
      severity: "critical",
    });
  }

  if (icon?.grid && icon.grid.rowStart !== 1) {
    errors.push({
      code: "CARD_STRUCTURE_INVALID",
      path,
      message: "icon must occupy row 1–2",
      severity: "critical",
    });
  }
  if (value?.grid && value.grid.rowStart !== 3) {
    errors.push({
      code: "CARD_STRUCTURE_INVALID",
      path,
      message: "stat value must be on row 3",
      severity: "critical",
    });
  }
  if (label?.grid && label.grid.rowStart !== 4) {
    errors.push({
      code: "CARD_STRUCTURE_INVALID",
      path,
      message: "label must be on row 4",
      severity: "critical",
    });
  }
}
