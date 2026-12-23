"use client";

import { useRef } from "react";
import type { SceneGraph } from "@/lib/sceneGraph/types";
import { useArtboardPreviewSize } from "@/hooks/useArtboardPreviewSize";
import { ArtboardScaledFrame } from "./ArtboardScaledFrame";
import { documentBackgroundStyle, SCENE_GRAPH_BASE_FONT } from "@/lib/sceneGraph/renderStyles";
import { SceneGraphNodeView } from "./SceneGraphNodeView";

type SceneGraphPreviewProps = {
  sceneGraph: SceneGraph;
  maxDisplayWidth?: number;
};

export function SceneGraphPreview({
  sceneGraph,
  maxDisplayWidth = 520,
}: SceneGraphPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widthPx = sceneGraph.document.width;
  const heightPx = sceneGraph.document.height;
  const { displayW, displayH, scale } = useArtboardPreviewSize(
    containerRef,
    widthPx,
    heightPx,
    maxDisplayWidth
  );

  const sorted = [...sceneGraph.nodes].sort((a, b) => a.zIndex - b.zIndex);

  return (
    <div ref={containerRef} className="flex w-full min-w-0 flex-col gap-2">
      <ArtboardScaledFrame
        designWidth={widthPx}
        designHeight={heightPx}
        displayW={displayW}
        displayH={displayH}
        scale={scale}
        className="rounded-xl border border-indigo-200 bg-white shadow-sm"
      >
        <div
          className="relative overflow-hidden"
          style={{
            width: widthPx,
            height: heightPx,
            fontFamily: SCENE_GRAPH_BASE_FONT,
            background:
              documentBackgroundStyle(sceneGraph.document.background) ?? "#ffffff",
          }}
        >
          {sorted.map((node) => (
            <SceneGraphNodeView key={node.id} node={node} />
          ))}
        </div>
      </ArtboardScaledFrame>
      <p className="text-xs text-slate-500">
        Scene graph render {displayW}×{displayH}px ({Math.round(scale * 100)}%
        of design {widthPx}×{heightPx})
      </p>
    </div>
  );
}
