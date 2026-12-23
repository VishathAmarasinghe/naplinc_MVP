"use client";

import { useRef } from "react";
import { useArtboardPreviewSize } from "@/hooks/useArtboardPreviewSize";
import { ArtboardScaledFrame } from "./ArtboardScaledFrame";

type HtmlIframePreviewProps = {
  srcdoc: string;
  widthPx: number;
  heightPx: number;
  allowScripts?: boolean;
};

export function HtmlIframePreview({
  srcdoc,
  widthPx,
  heightPx,
  allowScripts = false,
}: HtmlIframePreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { displayW, displayH, scale } = useArtboardPreviewSize(
    containerRef,
    widthPx,
    heightPx,
    widthPx
  );

  if (!srcdoc) {
    return (
      <p className="text-sm text-muted-foreground">Loading HTML canvas…</p>
    );
  }

  return (
    <div ref={containerRef} className="flex h-full w-full min-w-0 items-center justify-center">
      <ArtboardScaledFrame
        designWidth={widthPx}
        designHeight={heightPx}
        displayW={displayW}
        displayH={displayH}
        scale={scale}
        className="rounded-xl border border-border bg-background shadow-sm"
      >
        <iframe
          title="HTML design canvas"
          sandbox={
            allowScripts ? "allow-same-origin allow-scripts" : "allow-same-origin"
          }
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
    </div>
  );
}
