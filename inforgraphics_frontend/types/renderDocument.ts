import type { CanvasPreset } from "./layoutDocument";
import type { ConnectorRenderStyles } from "./connectorStyles";
import type { FrameRenderStyles } from "./frameStyles";
import type { IconRenderStyles } from "./iconStyles";
import type { ShapeRenderStyles } from "./shapeStyles";
import type { TextRenderStyles } from "./textTypography";

export type ContainerRenderStyles = {
  variant: "safe-area" | "section-debug";
  sectionKey?: string;
};

export type RenderNodeStyles =
  | TextRenderStyles
  | IconRenderStyles
  | ShapeRenderStyles
  | ConnectorRenderStyles
  | ContainerRenderStyles
  | FrameRenderStyles
  | Record<string, string | number>;

export type RenderBBox = { x: number; y: number; width: number; height: number };

/** Leaf drawable emitted by the layout compiler */
export type RenderLeafNode = {
  id: string;
  kind: "text" | "icon" | "image" | "line" | "arrow" | "shape" | "container";
  bbox: RenderBBox;
  zIndex: number;
  styles: RenderNodeStyles;
  payload: {
    text?: string;
    iconId?: string;
    iconPrefix?: string;
    iconName?: string;
    frameBackground?: boolean;
  };
};

/** Clipped group: background shape + children positioned inside the frame */
export type RenderFrameNode = {
  id: string;
  kind: "frame";
  bbox: RenderBBox;
  zIndex: number;
  styles: FrameRenderStyles;
  children: RenderLeafNode[];
  payload: {
    cardVariant?: string;
    cardSemantic?: string;
    cardLayout?: string;
  };
};

export type RenderTreeNode = RenderLeafNode | RenderFrameNode;

/** @deprecated Use RenderLeafNode */
export type RenderNode = RenderLeafNode;

export function isRenderFrameNode(node: RenderTreeNode): node is RenderFrameNode {
  return node.kind === "frame";
}

export function isFrameRenderStyles(
  styles: RenderNodeStyles
): styles is FrameRenderStyles {
  return (
    typeof styles === "object" &&
    styles !== null &&
    "clip" in styles &&
    (styles as FrameRenderStyles).clip === true
  );
}

export function isIconRenderStyles(
  styles: RenderNodeStyles
): styles is IconRenderStyles {
  return (
    typeof styles === "object" &&
    styles !== null &&
    "prefix" in styles &&
    "name" in styles &&
    "color" in styles
  );
}

export function isTextRenderStyles(
  styles: RenderNodeStyles
): styles is TextRenderStyles {
  return (
    typeof styles === "object" &&
    styles !== null &&
    "fontSize" in styles &&
    "textAlign" in styles
  );
}

export function isShapeRenderStyles(
  styles: RenderNodeStyles
): styles is ShapeRenderStyles {
  return (
    typeof styles === "object" &&
    styles !== null &&
    "shapeType" in styles &&
    "fillVariant" in styles
  );
}

export function isConnectorRenderStyles(
  styles: RenderNodeStyles
): styles is ConnectorRenderStyles {
  return (
    typeof styles === "object" &&
    styles !== null &&
    "connectorKind" in styles &&
    "x1" in styles
  );
}

export type RenderDocument = {
  schemaVersion: 1;
  canvas: {
    preset: CanvasPreset;
    widthPx: number;
    heightPx: number;
    backgroundColor?: string;
    safeArea: { top: number; right: number; bottom: number; left: number };
    contentBox: { x: number; y: number; width: number; height: number };
  };
  nodes: RenderTreeNode[];
  warnings: string[];
};
