"use client";

import { bboxToFramePercent } from "@/lib/layout/bboxPercent";
import type { BboxPercent } from "@/lib/layout/bboxPercent";
import type { RenderFrameNode } from "@/types/renderDocument";
import { RenderLeafNodes } from "./RenderLeafNodes";

type FrameRenderNodeProps = {
  frame: RenderFrameNode;
  displayScale: number;
  frameBboxPercent: BboxPercent;
};

const FRAME_BACKGROUND_SUFFIX = "-bg";

function isFrameBackgroundChild(child: { id: string; zIndex: number }): boolean {
  return child.id.endsWith(FRAME_BACKGROUND_SUFFIX) || child.zIndex === 1;
}

export function FrameRenderNode({
  frame,
  displayScale,
  frameBboxPercent,
}: FrameRenderNodeProps) {
  const { borderRadiusPx } = frame.styles;
  const borderRadius =
    borderRadiusPx >= 9999 ? "9999px" : `${borderRadiusPx}px`;

  const sortedChildren = [...frame.children].sort((a, b) => a.zIndex - b.zIndex);
  const backgroundChild = sortedChildren.find(isFrameBackgroundChild);
  const contentChildren = sortedChildren.filter(
    (child) => child !== backgroundChild
  );

  const fullFrameBbox = {
    left: "0%",
    top: "0%",
    width: "100%",
    height: "100%",
  };

  return (
    <div
      className="pointer-events-none absolute"
      style={{
        zIndex: frame.zIndex,
        left: frameBboxPercent.left,
        top: frameBboxPercent.top,
        width: frameBboxPercent.width,
        height: frameBboxPercent.height,
      }}
    >
      {backgroundChild && (
        <RenderLeafNodes
          node={backgroundChild}
          displayScale={displayScale}
          bboxPercent={fullFrameBbox}
        />
      )}

      <div
        className="absolute inset-0 overflow-hidden"
        style={{ borderRadius }}
      >
        {contentChildren.map((child) => (
          <RenderLeafNodes
            key={child.id}
            node={child}
            displayScale={displayScale}
            bboxPercent={bboxToFramePercent(child.bbox, frame.bbox)}
          />
        ))}
      </div>
    </div>
  );
}
