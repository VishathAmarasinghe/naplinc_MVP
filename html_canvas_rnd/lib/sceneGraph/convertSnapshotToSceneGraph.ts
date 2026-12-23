import type { DomSnapshot, DomSnapshotNode } from "@/lib/domSnapshot/types";
import { isTransparentColor } from "@/lib/domSnapshot/parseCssValues";
import { assignZIndexToSceneNodes, sortNodesForZIndex } from "./assignZIndex";
import { fillsFromBox } from "./parseBackground";
import { parseBoxShadow } from "./parseBoxShadow";
import { mapTextAlign } from "./mapTextAlign";
import type {
  CornerRadius,
  SceneGraph,
  SceneGraphNode,
  SceneNodeType,
  SceneStroke,
  SceneTextStyle,
  TextPadding,
} from "./types";

function roundPx(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function cornerRadiusFromBox(box: NonNullable<DomSnapshotNode["computed"]["box"]>): CornerRadius {
  return {
    topLeft: box.borderTopLeftRadiusPx,
    topRight: box.borderTopRightRadiusPx,
    bottomRight: box.borderBottomRightRadiusPx,
    bottomLeft: box.borderBottomLeftRadiusPx,
  };
}

function hasClipOverflow(node: DomSnapshotNode): boolean {
  const { overflow, overflowX, overflowY } = node.computed;
  return (
    overflow === "hidden" ||
    overflowX === "hidden" ||
    overflowY === "hidden"
  );
}

function inferSceneType(node: DomSnapshotNode): SceneNodeType {
  if (node.kind === "text") return "text";
  if (node.kind === "image") return "image";

  const hasChildren = node.childrenIds.length > 0;
  const box = node.computed.box;
  const hasVisualBox =
    box &&
    (box.borderRadiusPx > 0 ||
      box.boxShadow ||
      box.borderWidthPx > 0 ||
      !isTransparentColor(box.backgroundColor) ||
      Boolean(box.backgroundImage));

  if (hasChildren && (hasVisualBox || hasClipOverflow(node))) {
    return "frame";
  }
  if (hasChildren) return "group";
  if (hasVisualBox) return "shape";
  return "group";
}

function strokesFromBox(
  box: NonNullable<DomSnapshotNode["computed"]["box"]>
): SceneStroke[] | undefined {
  if (box.borderWidthPx <= 0 || box.borderStyle === "none") return undefined;
  return [
    {
      color: box.borderColor,
      width: box.borderWidthPx,
      position: "inside",
    },
  ];
}

function paddingFromBox(
  box: NonNullable<DomSnapshotNode["computed"]["box"]>
): TextPadding {
  return [
    box.paddingTopPx,
    box.paddingRightPx,
    box.paddingBottomPx,
    box.paddingLeftPx,
  ];
}

/** Inline chips (highlights) use style.background; block text boxes use node.fills */
function isInlineTextHighlight(node: DomSnapshotNode): boolean {
  const box = node.computed.box;
  if (!box || isTransparentColor(box.backgroundColor)) return false;

  const display = node.computed.display?.toLowerCase() ?? "";
  if (display === "inline" || display === "inline-block") return true;

  const hasPadding =
    box.paddingTopPx > 0 ||
    box.paddingRightPx > 0 ||
    box.paddingBottomPx > 0 ||
    box.paddingLeftPx > 0;
  const hasRadius = box.borderRadiusPx > 0;

  return hasPadding || (hasRadius && display !== "block" && display !== "flex");
}

function textStyleFromNode(node: DomSnapshotNode): SceneTextStyle | undefined {
  const t = node.computed.typography;
  if (!t) return undefined;

  const style: SceneTextStyle = {
    fontFamily: t.fontFamily,
    fontWeight: t.fontWeight,
    fontSize: t.fontSizePx,
    lineHeight: t.lineHeightPx,
    letterSpacing: t.letterSpacing,
    textTransform: t.textTransform,
    color: t.color,
    textAlign: mapTextAlign(t.textAlign),
    display: node.computed.display || undefined,
  };

  const box = node.computed.box;
  if (!box || !isInlineTextHighlight(node)) return style;

  if (!isTransparentColor(box.backgroundColor)) {
    style.background = box.backgroundColor;
  }
  if (
    box.paddingTopPx > 0 ||
    box.paddingRightPx > 0 ||
    box.paddingBottomPx > 0 ||
    box.paddingLeftPx > 0
  ) {
    style.padding = paddingFromBox(box);
  }
  if (box.borderRadiusPx > 0) {
    style.borderRadius = box.borderRadiusPx;
  }

  return style;
}

function boxVisualsFromBox(
  base: SceneGraphNode,
  box: NonNullable<DomSnapshotNode["computed"]["box"]>,
  type: SceneNodeType
): SceneGraphNode {
  const fills = fillsFromBox(box);
  const shadow = box.boxShadow ? parseBoxShadow(box.boxShadow) : null;
  const effects = shadow ? [shadow] : undefined;
  const strokes = strokesFromBox(box);

  return {
    ...base,
    clipContent: type === "frame" && base.clipContent,
    fills: fills.length > 0 ? fills : undefined,
    strokes,
    effects,
    cornerRadius:
      box.borderRadiusPx > 0 ? cornerRadiusFromBox(box) : undefined,
  };
}

/** Skip parent text when probed text children will render the same content (P1.3). */
function buildOmitParentTextIds(snapshot: DomSnapshot): Set<string> {
  const byId = new Map(snapshot.nodes.map((n) => [n.id, n]));
  const omit = new Set<string>();

  for (const node of snapshot.nodes) {
    if (node.kind !== "text") continue;
    const hasTextChild = node.childrenIds.some((childId) => {
      const child = byId.get(childId);
      return child?.kind === "text";
    });
    if (hasTextChild) omit.add(node.id);
  }

  return omit;
}

function convertNode(
  node: DomSnapshotNode,
  omitTextContent: Set<string>
): SceneGraphNode {
  const { bbox } = node;
  const type = inferSceneType(node);
  const box = node.computed.box;

  const base: SceneGraphNode = {
    id: node.id,
    type,
    name: node.id,
    x: roundPx(bbox.x),
    y: roundPx(bbox.y),
    width: roundPx(bbox.width),
    height: roundPx(bbox.height),
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    zIndex: 0,
    children: node.childrenIds.length > 0 ? [...node.childrenIds] : undefined,
  };

  if (type === "text") {
    const textNode: SceneGraphNode = {
      ...base,
      content: omitTextContent.has(node.id) ? "" : (node.text ?? ""),
      style: textStyleFromNode(node),
    };

    if (box && !isInlineTextHighlight(node)) {
      return boxVisualsFromBox(textNode, box, type);
    }

    return textNode;
  }

  if (type === "image" && node.computed.image) {
    return {
      ...base,
      src: node.computed.image.src,
      objectFit: node.computed.image.objectFit,
      cornerRadius: box ? cornerRadiusFromBox(box) : undefined,
    };
  }

  if (box) {
    return boxVisualsFromBox(
      {
        ...base,
        clipContent: type === "frame" && hasClipOverflow(node),
      },
      box,
      type
    );
  }

  return base;
}

function documentBackground(snapshot: DomSnapshot): SceneGraph["document"]["background"] {
  const root = snapshot.nodes.find((n) => n.id === snapshot.rootId);
  const box = root?.computed.box;
  if (!box) return { type: "solid", color: "#ffffff" };

  const fills = fillsFromBox(box);
  return fills[0] ?? { type: "solid", color: "#ffffff" };
}

/**
 * Module 4 — convert DOM snapshot into flat scene graph JSON.
 */
export function convertSnapshotToSceneGraph(snapshot: DomSnapshot): SceneGraph {
  const sorted = sortNodesForZIndex(snapshot.nodes);
  const sortedIds = sorted.map((n) => n.id);

  const omitTextContent = buildOmitParentTextIds(snapshot);
  let nodes = sorted.map((n) => convertNode(n, omitTextContent));
  nodes = assignZIndexToSceneNodes(sortedIds, nodes);

  return {
    schemaVersion: 1,
    document: {
      id: `doc_${snapshot.rootId}`,
      name: "HTML Layout Import",
      width: snapshot.widthPx,
      height: snapshot.heightPx,
      background: documentBackground(snapshot),
      safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
      meta: {
        version: "1.0.0",
        createdAt: new Date().toISOString(),
        sourcePreset: snapshot.preset,
      },
    },
    nodes,
  };
}
