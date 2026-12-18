import type { CardLayout, CardSemantic } from "@/types/cardStyles";
import type { GridPlacement, LayoutComponent, LayoutNode } from "@/types/layoutDocument";

type ContentSlot =
  | "icon"
  | "image"
  | "title"
  | "stat"
  | "label"
  | "body"
  | "media"
  | "custom";

function slotForChild(child: LayoutNode): ContentSlot {
  if (child.type !== "component" || !child.component) return "custom";
  const c = child.component;
  if (c.kind === "icon") return "icon";
  if (c.kind === "image") return "image";
  if (c.role === "title" || c.typography?.variant === "title") return "title";
  if (c.role === "stat" || c.typography?.variant === "stat") return "stat";
  if (c.role === "label" || c.typography?.variant === "label") return "label";
  if (c.role === "body" || c.typography?.variant === "body") return "body";
  if (c.kind === "text") return "body";
  return "custom";
}

type SlotPlacement = Partial<Record<ContentSlot, GridPlacement>>;

function verticalStatisticGrid(rows: number, cols: number): SlotPlacement {
  return {
    icon: { colStart: 1, colSpan: cols, rowStart: 1, rowSpan: Math.max(1, Math.floor(rows / 2)) },
    stat: {
      colStart: 1,
      colSpan: cols,
      rowStart: Math.max(2, rows - 1),
      rowSpan: 1,
    },
    label: { colStart: 1, colSpan: cols, rowStart: rows, rowSpan: 1 },
    title: { colStart: 1, colSpan: cols, rowStart: 1, rowSpan: 1 },
    body: { colStart: 1, colSpan: cols, rowStart: 2, rowSpan: rows - 1 },
  };
}

function verticalGenericGrid(rows: number, cols: number): SlotPlacement {
  return {
    media: { colStart: 1, colSpan: cols, rowStart: 1, rowSpan: Math.max(1, Math.floor(rows * 0.4)) },
    image: { colStart: 1, colSpan: cols, rowStart: 1, rowSpan: Math.max(1, Math.floor(rows * 0.45)) },
    icon: { colStart: 1, colSpan: cols, rowStart: 1, rowSpan: Math.max(1, Math.floor(rows * 0.35)) },
    title: {
      colStart: 1,
      colSpan: cols,
      rowStart: Math.max(2, Math.ceil(rows * 0.35)),
      rowSpan: 1,
    },
    stat: {
      colStart: 1,
      colSpan: cols,
      rowStart: Math.max(2, rows - 1),
      rowSpan: 1,
    },
    body: { colStart: 1, colSpan: cols, rowStart: 2, rowSpan: Math.max(1, rows - 2) },
    label: { colStart: 1, colSpan: cols, rowStart: rows, rowSpan: 1 },
  };
}

function horizontalFeatureGrid(rows: number, cols: number): SlotPlacement {
  const iconCols = Math.max(1, Math.min(2, Math.floor(cols / 3)));
  const textStart = iconCols + 1;
  const textSpan = Math.max(1, cols - iconCols);
  return {
    icon: { colStart: 1, colSpan: iconCols, rowStart: 1, rowSpan: rows },
    image: { colStart: 1, colSpan: iconCols, rowStart: 1, rowSpan: rows },
    title: { colStart: textStart, colSpan: textSpan, rowStart: 1, rowSpan: 1 },
    body: { colStart: textStart, colSpan: textSpan, rowStart: 2, rowSpan: rows - 1 },
    stat: { colStart: textStart, colSpan: textSpan, rowStart: 1, rowSpan: Math.max(1, rows - 1) },
    label: { colStart: textStart, colSpan: textSpan, rowStart: rows, rowSpan: 1 },
  };
}

function stackGrid(
  rows: number,
  cols: number,
  orderedSlots: ContentSlot[]
): SlotPlacement {
  const placements: SlotPlacement = {};
  let row = 1;
  for (const slot of orderedSlots) {
    if (row > rows) break;
    placements[slot] = { colStart: 1, colSpan: cols, rowStart: row, rowSpan: 1 };
    row += 1;
  }
  return placements;
}

function grid2x2(rows: number, cols: number): SlotPlacement {
  const halfC = Math.max(1, Math.floor(cols / 2));
  const halfR = Math.max(1, Math.floor(rows / 2));
  return {
    icon: { colStart: 1, colSpan: halfC, rowStart: 1, rowSpan: halfR },
    stat: { colStart: halfC + 1, colSpan: cols - halfC, rowStart: 1, rowSpan: halfR },
    label: { colStart: 1, colSpan: halfC, rowStart: halfR + 1, rowSpan: rows - halfR },
    body: { colStart: halfC + 1, colSpan: cols - halfC, rowStart: halfR + 1, rowSpan: rows - halfR },
    title: { colStart: 1, colSpan: cols, rowStart: 1, rowSpan: 1 },
  };
}

function resolveSlotPlacements(
  layout: CardLayout,
  semantic: CardSemantic,
  subgrid: { columns: number; rows: number }
): SlotPlacement {
  const { columns: cols, rows } = subgrid;

  if (layout === "horizontal") {
    return horizontalFeatureGrid(rows, cols);
  }
  if (layout === "stack") {
    return stackGrid(rows, cols, ["icon", "title", "stat", "body", "label"]);
  }
  if (layout === "grid") {
    return grid2x2(rows, cols);
  }

  if (semantic === "statistic" || layout === "vertical") {
    return verticalStatisticGrid(rows, cols);
  }
  return verticalGenericGrid(rows, cols);
}

/**
 * Assigns `grid` on card children that omit placement, using layout + semantic slots.
 */
export function applyCardLayoutToChildren(
  children: LayoutNode[],
  layout: CardLayout,
  semantic: CardSemantic,
  subgrid: { columns: number; rows: number }
): LayoutNode[] {
  const slots = resolveSlotPlacements(layout, semantic, subgrid);
  const usedCustom: LayoutNode[] = [];
  let customRow = 1;

  return children.map((child) => {
    if (child.type !== "component" || child.grid) {
      return child;
    }

    const slot = slotForChild(child);
    const placement = slots[slot];

    if (placement) {
      return { ...child, grid: placement };
    }

    const grid: GridPlacement = {
      colStart: 1,
      colSpan: subgrid.columns,
      rowStart: Math.min(customRow, subgrid.rows),
      rowSpan: 1,
    };
    customRow += 1;
    usedCustom.push(child);
    return { ...child, grid };
  });
}

export function inferCardLayoutFromChildren(
  children: LayoutNode[],
  semantic: CardSemantic
): CardLayout {
  if (semantic === "statistic") return "vertical";
  if (semantic === "feature") return "horizontal";

  const slots = children
    .filter((c) => c.type === "component")
    .map(slotForChild);

  if (slots.includes("icon") && (slots.includes("title") || slots.includes("body"))) {
    const hasVerticalStack = children.some(
      (c) => c.grid && c.grid.colSpan >= (c.grid.colStart ? 2 : 2)
    );
    return hasVerticalStack ? "vertical" : "horizontal";
  }
  return "vertical";
}
