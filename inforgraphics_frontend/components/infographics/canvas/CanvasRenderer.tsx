"use client";

import { bboxToCanvasPercent } from "@/lib/layout/bboxPercent";
import { useArtboardDisplay } from "./ArtboardDisplayContext";
import type { RenderDocument } from "@/types/renderDocument";
import { isRenderFrameNode } from "@/types/renderDocument";
import { FrameRenderNode } from "./FrameRenderNode";
import { GridOverlay } from "./GridOverlay";
import { CanvasGeneratingOverlay } from "./CanvasGeneratingOverlay";
import { RenderLeafNodes } from "./RenderLeafNodes";

type CanvasRendererProps = {
  renderDocument: RenderDocument | null;
  showGrid?: boolean;
  showSafeAreaGuide?: boolean;
  showSectionDebug?: boolean;
};

export function CanvasRenderer({
  renderDocument,
  showGrid = false,
  showSafeAreaGuide = true,
  showSectionDebug = false,
}: CanvasRendererProps) {
  if (!renderDocument) {
    return (
      <div className="infographic-text-muted flex h-full items-center justify-center p-6 text-center text-sm">
        Load a layout JSON to preview
      </div>
    );
  }

  const w = renderDocument.canvas.widthPx;
  const h = renderDocument.canvas.heightPx;
  const { displayScale } = useArtboardDisplay();

  const nodes = renderDocument.nodes.filter((n) => {
    if (!showSafeAreaGuide && n.kind === "container") {
      const variant =
        "variant" in n.styles
          ? (n.styles as { variant?: string }).variant
          : undefined;
      if (variant === "safe-area") return false;
    }
    if (!showSectionDebug && n.kind === "container") {
      const variant =
        "variant" in n.styles
          ? (n.styles as { variant?: string }).variant
          : undefined;
      if (variant === "section-debug") return false;
    }
    if (
      n.kind === "container" &&
      !("variant" in n.styles &&
        ((n.styles as { variant?: string }).variant === "safe-area" ||
          (n.styles as { variant?: string }).variant === "section-debug"))
    ) {
      return false;
    }
    return true;
  });

  const sorted = [...nodes].sort((a, b) => a.zIndex - b.zIndex);

  const canvasBg = renderDocument.canvas.backgroundColor;

  return (
    <CanvasGeneratingOverlay>
      <div className="relative h-full w-full">
      <div
        className="absolute inset-0 z-0"
        style={canvasBg ? { backgroundColor: canvasBg } : undefined}
        aria-hidden
      />
      {showGrid ? <GridOverlay /> : null}
      {sorted.map((node) => {
        if (isRenderFrameNode(node)) {
          return (
            <FrameRenderNode
              key={node.id}
              frame={node}
              displayScale={displayScale}
              frameBboxPercent={bboxToCanvasPercent(node.bbox, w, h)}
            />
          );
        }

        return (
          <RenderLeafNodes
            key={node.id}
            node={node}
            displayScale={displayScale}
            bboxPercent={bboxToCanvasPercent(node.bbox, w, h)}
          />
        );
      })}
      </div>
    </CanvasGeneratingOverlay>
  );
}
