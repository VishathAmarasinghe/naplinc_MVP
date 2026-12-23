"use client";

import { useRef } from "react";
import type { DesignDocument } from "@/lib/designDocument/types";
import { useArtboardPreviewSize } from "@/hooks/useArtboardPreviewSize";
import { ArtboardScaledFrame } from "./ArtboardScaledFrame";
import { DESIGN_DOCUMENT_BASE_FONT } from "@/lib/designDocument/renderStyles";
import { DesignDocumentNodeView } from "./DesignDocumentNodeView";

type DesignDocumentPreviewProps = {
  document: DesignDocument;
  maxDisplayWidth?: number;
};

export function DesignDocumentPreview({
  document,
  maxDisplayWidth = 520,
}: DesignDocumentPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widthPx = document.canvas.width;
  const heightPx = document.canvas.height;
  const { displayW, displayH, scale } = useArtboardPreviewSize(
    containerRef,
    widthPx,
    heightPx,
    maxDisplayWidth
  );

  return (
    <div ref={containerRef} className="flex w-full min-w-0 flex-col gap-2">
      <ArtboardScaledFrame
        designWidth={widthPx}
        designHeight={heightPx}
        displayW={displayW}
        displayH={displayH}
        scale={scale}
        className="rounded-xl border border-emerald-200 bg-white shadow-sm"
      >
        <div
          className="relative overflow-hidden"
          style={{
            width: widthPx,
            height: heightPx,
            fontFamily: DESIGN_DOCUMENT_BASE_FONT,
            background: document.canvas.background || "#ffffff",
          }}
        >
          {document.nodes.map((node) => (
            <DesignDocumentNodeView key={node.id} node={node} />
          ))}
        </div>
      </ArtboardScaledFrame>
      <p className="text-xs text-slate-500">
        DesignDocument render {displayW}×{displayH}px ({Math.round(scale * 100)}%
        of design {widthPx}×{heightPx})
      </p>
    </div>
  );
}

