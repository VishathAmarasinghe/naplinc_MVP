import type { DomSnapshot, DomSnapshotNode } from "@/lib/domSnapshot/types";
import { isTransparentColor } from "@/lib/domSnapshot/parseCssValues";
import type {
  DesignDocument,
  DesignFill,
  DesignFrameNode,
  DesignGridLayout,
  DesignLayoutBox,
  DesignLayoutMode,
  DesignNode,
  DesignTextRun,
  DesignTextNode,
  DesignTextStyle,
} from "./types";

function roundPx(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function boxFromBbox(b: { x: number; y: number; width: number; height: number }): DesignLayoutBox {
  return {
    x: roundPx(b.x),
    y: roundPx(b.y),
    width: roundPx(b.width),
    height: roundPx(b.height),
  };
}

function relativeBox(childAbs: DesignLayoutBox, parentAbs: DesignLayoutBox): DesignLayoutBox {
  return {
    x: roundPx(childAbs.x - parentAbs.x),
    y: roundPx(childAbs.y - parentAbs.y),
    width: childAbs.width,
    height: childAbs.height,
  };
}

function fillsFromSnapshotNode(node: DomSnapshotNode): DesignFill[] | undefined {
  const box = node.computed.box;
  if (!box) return undefined;

  const fills: DesignFill[] = [];
  if (box.backgroundImage) {
    fills.push({ type: "raw-background-image", value: box.backgroundImage });
  }
  if (box.backgroundColor && !isTransparentColor(box.backgroundColor)) {
    fills.push({ type: "solid", color: box.backgroundColor });
  }
  return fills.length ? fills : undefined;
}

function strokesFromSnapshotNode(node: DomSnapshotNode) {
  const box = node.computed.box;
  if (!box) return undefined;
  if (!box.borderWidthPx || box.borderWidthPx <= 0) return undefined;
  if ((box.borderStyle ?? "").toLowerCase() === "none") return undefined;
  return [{ width: box.borderWidthPx, color: box.borderColor }];
}

function shadowsFromSnapshotNode(node: DomSnapshotNode) {
  const box = node.computed.box;
  if (!box?.boxShadow) return undefined;
  return [{ value: box.boxShadow }];
}

function clipFromSnapshotNode(node: DomSnapshotNode) {
  const box = node.computed.box;
  const radius =
    box && box.borderRadiusPx > 0 ? box.borderRadiusPx : undefined;
  const overflowHidden =
    node.computed.overflow === "hidden" ||
    node.computed.overflowX === "hidden" ||
    node.computed.overflowY === "hidden";

  if (!overflowHidden && radius === undefined) return undefined;
  return {
    overflowHidden: overflowHidden || undefined,
    borderRadiusPx: radius,
  };
}

function layoutModeFromNode(node: DomSnapshotNode): DesignLayoutMode {
  const display = node.computed.layout?.display ?? node.computed.display ?? "";
  const d = display.toLowerCase();
  if (d === "flex" || d === "inline-flex") return "flex";
  if (d === "grid" || d === "inline-grid") return "grid";
  return "absolute";
}

function gridFromNode(node: DomSnapshotNode): DesignGridLayout | undefined {
  return node.computed.layout?.grid;
}

function normalizeDisplayText(text: string): string {
  // Remove indentation/newlines introduced by HTML formatting while preserving explicit line breaks.
  return text
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n[ \t]+/g, "\n")
    .replace(/\s*\n\s*/g, "\n")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function isInlineHighlightText(node: DomSnapshotNode): boolean {
  const box = node.computed.box;
  if (!box) return false;
  if (!box.backgroundColor || isTransparentColor(box.backgroundColor)) return false;

  const display = (node.computed.display ?? "").toLowerCase();
  if (display === "inline" || display === "inline-block") return true;

  const hasPadding =
    box.paddingTopPx > 0 ||
    box.paddingRightPx > 0 ||
    box.paddingBottomPx > 0 ||
    box.paddingLeftPx > 0;

  // Border radius + non-block-ish display often indicates an inline chip highlight.
  // Exclude grid/flex because those are usually badge-like boxes.
  const hasRadius = box.borderRadiusPx > 0;
  if (display === "grid" || display === "flex") return false;
  return hasPadding || (hasRadius && display !== "block");
}

function textStyleFromNode(node: DomSnapshotNode): DesignTextStyle {
  const t = node.computed.typography;
  const box = node.computed.box;

  // Typography is expected for text nodes in our snapshot.
  // If missing, we still return a safe baseline to keep JSON valid.
  const base: DesignTextStyle = {
    fontFamily: t?.fontFamily ?? "system-ui",
    fontSize: t?.fontSizePx ?? 16,
    fontWeight: t?.fontWeight ?? "400",
    lineHeight: t?.lineHeightPx ?? null,
    letterSpacing: t?.letterSpacing ?? "normal",
    textTransform: t?.textTransform ?? "none",
    color: t?.color ?? "rgb(0, 0, 0)",
    textAlign: t?.textAlign ?? "left",
    display: node.computed.display || undefined,
  };

  // Highlight background is only for inline chip-style text. Badge-like boxes use node-level fills.
  if (box && isInlineHighlightText(node) && !isTransparentColor(box.backgroundColor)) {
    base.background = box.backgroundColor;
  }
  if (box) {
    const padding = [
      box.paddingTopPx,
      box.paddingRightPx,
      box.paddingBottomPx,
      box.paddingLeftPx,
    ] as const;
    if (padding.some((p) => p > 0)) {
      base.padding = padding as any;
    }
    if (box.borderRadiusPx > 0) {
      base.borderRadius = box.borderRadiusPx;
    }
  }

  return base;
}

function runsFromSnapshot(node: DomSnapshotNode): DesignTextRun[] | undefined {
  if (!node.textRuns?.length) return undefined;
  return node.textRuns.map((r) => ({
    text: r.text,
    style: {
      fontFamily: r.typography.fontFamily,
      fontSize: r.typography.fontSizePx,
      fontWeight: r.typography.fontWeight,
      lineHeight: r.typography.lineHeightPx,
      letterSpacing: r.typography.letterSpacing,
      textTransform: r.typography.textTransform,
      color: r.typography.color,
      textAlign: r.typography.textAlign,
    },
  }));
}

function makeBase(
  node: DomSnapshotNode,
  measuredAbs: DesignLayoutBox,
  layout: DesignLayoutBox
): Pick<DesignFrameNode, "id" | "name" | "visible" | "locked" | "measured" | "layout"> {
  return {
    id: node.id,
    name: node.id,
    visible: true,
    locked: false,
    measured: measuredAbs,
    layout,
  };
}

function exportNodeTree(
  nodeId: string,
  byId: Map<string, DomSnapshotNode>,
  parentMeasuredAbs?: DesignLayoutBox
): DesignNode | null {
  const node = byId.get(nodeId);
  if (!node) return null;

  const measuredAbs = boxFromBbox(node.bbox);
  const layout = parentMeasuredAbs ? relativeBox(measuredAbs, parentMeasuredAbs) : measuredAbs;

  if (node.kind === "image" && node.computed.image?.src) {
    return {
      ...makeBase(node, measuredAbs, layout),
      type: "image",
      src: node.computed.image.src,
      objectFit: node.computed.image.objectFit || undefined,
    };
  }

  if (node.kind === "text") {
    const content = normalizeDisplayText(node.text ?? "");
    const textNode: DesignTextNode = {
      ...makeBase(node, measuredAbs, layout),
      type: "text",
      content,
      style: textStyleFromNode(node),
      runs: runsFromSnapshot(node),
    };

    // Phase 3.5: if this is a badge-like text box (e.g. numbered circle),
    // store visuals as fills + clip so renderer can draw a proper box behind text.
    const box = node.computed.box;
    if (box && box.backgroundColor && !isTransparentColor(box.backgroundColor)) {
      const display = (node.computed.display ?? "").toLowerCase();
      const isBadgeLike =
        (display === "grid" || display === "flex" || display === "block") &&
        measuredAbs.width > 0 &&
        measuredAbs.height > 0 &&
        box.borderRadiusPx >= Math.min(measuredAbs.width, measuredAbs.height) / 2;
      if (isBadgeLike) {
        textNode.fills = [{ type: "solid", color: box.backgroundColor }];
        textNode.clip = { borderRadiusPx: box.borderRadiusPx };
      }
    }

    return textNode;
  }

  // Containers: group/frame
  const children: DesignNode[] = [];
  for (const childId of node.childrenIds) {
    const child = exportNodeTree(childId, byId, measuredAbs);
    if (child) children.push(child);
  }

  const fills = fillsFromSnapshotNode(node);
  const strokes = strokesFromSnapshotNode(node);
  const shadows = shadowsFromSnapshotNode(node);
  const clip = clipFromSnapshotNode(node);

  const frameNode: DesignFrameNode = {
    ...makeBase(node, measuredAbs, layout),
    type: fills?.length || clip?.overflowHidden ? "frame" : "group",
    layoutMode: layoutModeFromNode(node),
    flex: node.computed.layout?.flex,
    grid: gridFromNode(node),
    fills,
    strokes,
    shadows,
    clip,
    children,
  };
  return frameNode;
}

export function exportDesignDocumentFromSnapshot(snapshot: DomSnapshot): DesignDocument {
  const byId = new Map(snapshot.nodes.map((n) => [n.id, n]));
  const createdAt = new Date().toISOString();

  // Root is snapshot.rootId; export its children as document nodes.
  const root = byId.get(snapshot.rootId);
  const rootAbs = root ? boxFromBbox(root.bbox) : boxFromBbox({ x: 0, y: 0, width: snapshot.widthPx, height: snapshot.heightPx });

  const nodes: DesignNode[] = [];
  const topIds = root?.childrenIds?.length ? root.childrenIds : snapshot.tree.children.map((c) => c.id);
  for (const id of topIds) {
    const out = exportNodeTree(id, byId, rootAbs);
    if (out) nodes.push(out);
  }

  const background =
    root?.computed.box?.backgroundColor && !isTransparentColor(root.computed.box.backgroundColor)
      ? root.computed.box.backgroundColor
      : "#ffffff";

  return {
    type: "document",
    id: `doc_${snapshot.rootId}`,
    version: "1.0",
    canvas: {
      width: snapshot.widthPx,
      height: snapshot.heightPx,
      background,
    },
    nodes,
    meta: {
      preset: snapshot.preset,
      createdAt,
      source: "html-css",
    },
  };
}

