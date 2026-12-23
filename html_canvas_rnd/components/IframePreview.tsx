"use client";

import { useRef } from "react";
import { useArtboardPreviewSize } from "@/hooks/useArtboardPreviewSize";
import { ArtboardScaledFrame } from "./ArtboardScaledFrame";

type IframePreviewProps = {
  srcdoc: string;
  widthPx: number;
  heightPx: number;
  maxDisplayWidth?: number;
  allowScripts?: boolean;
};

export function IframePreview({
  srcdoc,
  widthPx,
  heightPx,
  maxDisplayWidth = 520,
  allowScripts = false,
}: IframePreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { displayW, displayH, scale } = useArtboardPreviewSize(
    containerRef,
    widthPx,
    heightPx,
    maxDisplayWidth
  );

  if (!srcdoc) {
    return (
      <p className="text-sm text-slate-500">Load a fixture to preview.</p>
    );
  }

  return (
    <div ref={containerRef} className="flex w-full min-w-0 flex-col gap-2">
      <ArtboardScaledFrame
        designWidth={widthPx}
        designHeight={heightPx}
        displayW={displayW}
        displayH={displayH}
        scale={scale}
        className="rounded-xl border border-slate-200 bg-white shadow-sm"
      >
        <iframe
          title="Layout preview"
          sandbox={allowScripts ? "allow-same-origin allow-scripts" : "allow-same-origin"}
          srcDoc={srcdoc}
          width={widthPx}
          height={heightPx}
          className="block border-0"
          style={{
            width: widthPx,
            height: heightPx,
          }}
        />
      </ArtboardScaledFrame>
      <p className="text-xs text-slate-500">
        Preview {displayW}×{displayH}px ({Math.round(scale * 100)}% of design{" "}
        {widthPx}×{heightPx})
      </p>
    </div>
  );
}
