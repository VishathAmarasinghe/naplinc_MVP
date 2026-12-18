"use client";

import type { RenderLeafNode } from "@/types/renderDocument";
import {
  isConnectorRenderStyles,
  isIconRenderStyles,
  isShapeRenderStyles,
  isTextRenderStyles,
} from "@/types/renderDocument";
import type { BboxPercent } from "@/lib/layout/bboxPercent";
import { ConnectorRenderNode } from "./ConnectorRenderNode";
import { IconRenderNode } from "./IconRenderNode";
import { ShapeRenderNode } from "./ShapeRenderNode";
import { TextRenderNode } from "./TextRenderNode";

type RenderLeafNodesProps = {
  node: RenderLeafNode;
  displayScale: number;
  bboxPercent: BboxPercent;
};

export function RenderLeafNodes({
  node,
  displayScale,
  bboxPercent,
}: RenderLeafNodesProps) {
  const variant =
    "variant" in node.styles
      ? (node.styles as { variant?: string }).variant
      : undefined;

  if (variant === "safe-area") {
    return (
      <div
        key={node.id}
        className="pointer-events-none absolute z-0 rounded-sm border-2 border-dashed border-primary/35 bg-transparent"
        style={{
          left: bboxPercent.left,
          top: bboxPercent.top,
          width: bboxPercent.width,
          height: bboxPercent.height,
        }}
      />
    );
  }

  if (node.kind === "container" && variant === "section-debug") {
    const sectionKey =
      "sectionKey" in node.styles
        ? (node.styles as { sectionKey?: string }).sectionKey
        : undefined;
    return (
      <div
        key={node.id}
        className="infographic-section-debug absolute"
        style={{
          zIndex: node.zIndex,
          left: bboxPercent.left,
          top: bboxPercent.top,
          width: bboxPercent.width,
          height: bboxPercent.height,
        }}
      >
        {sectionKey && (
          <span className="absolute left-1 top-1 rounded bg-primary/10 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-primary">
            {sectionKey}
          </span>
        )}
      </div>
    );
  }

  if (
    (node.kind === "line" || node.kind === "arrow") &&
    isConnectorRenderStyles(node.styles)
  ) {
    return (
      <ConnectorRenderNode
        key={node.id}
        zIndex={node.zIndex}
        nodeId={node.id}
        styles={node.styles}
        designWidth={node.bbox.width}
        designHeight={node.bbox.height}
        bboxPercent={bboxPercent}
      />
    );
  }

  if (node.kind === "shape" && isShapeRenderStyles(node.styles)) {
    return (
      <ShapeRenderNode
        key={node.id}
        zIndex={node.zIndex}
        nodeId={node.id}
        styles={node.styles}
        designWidth={node.bbox.width}
        designHeight={node.bbox.height}
        bboxPercent={bboxPercent}
      />
    );
  }

  if (node.kind === "icon" && isIconRenderStyles(node.styles)) {
    return (
      <IconRenderNode
        key={node.id}
        zIndex={node.zIndex}
        styles={node.styles}
        designSizePx={Math.min(node.bbox.width, node.bbox.height)}
        bboxPercent={bboxPercent}
      />
    );
  }

  if (node.kind === "text" && node.payload.text && isTextRenderStyles(node.styles)) {
    return (
      <TextRenderNode
        key={node.id}
        zIndex={node.zIndex}
        text={node.payload.text}
        styles={node.styles}
        displayScale={displayScale}
        bboxPercent={bboxPercent}
      />
    );
  }

  return null;
}
