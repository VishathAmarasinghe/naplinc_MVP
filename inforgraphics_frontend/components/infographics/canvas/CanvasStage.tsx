"use client";

import { useCallback, useRef } from "react";
import { CANVAS_DISPLAY } from "@/lib/constants/canvas";
import type { CanvasPreset } from "@/types/infographic";
import { useLayoutSessionStore } from "@/stores/layoutSessionStore";
import { useArtboardDisplaySize } from "@/hooks/useArtboardDisplaySize";
import { cn } from "@/lib/utils";
import { ArtboardDisplayProvider } from "./ArtboardDisplayContext";

type CanvasStageProps = {
  preset: CanvasPreset;
  children: React.ReactNode;
  className?: string;
};

export function CanvasStage({ preset, children, className }: CanvasStageProps) {
  const { widthPx, heightPx } = CANVAS_DISPLAY[preset];
  const canvasZoom = useLayoutSessionStore((s) => s.canvasZoom);
  const setCanvasZoom = useLayoutSessionStore((s) => s.setCanvasZoom);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const artboardSize = useArtboardDisplaySize(workspaceRef, preset);

  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.08 : 0.08;
      setCanvasZoom(canvasZoom + delta);
    },
    [canvasZoom, setCanvasZoom]
  );

  return (
    <div
      ref={workspaceRef}
      className={cn(
        "infographic-canvas-workspace flex min-h-0 flex-1 items-center justify-center overflow-auto p-6 lg:p-8",
        className
      )}
      onWheel={handleWheel}
    >
      <ArtboardDisplayProvider value={artboardSize}>
        <div
          className="flex max-h-full max-w-full items-center justify-center transition-transform duration-150 ease-out"
          style={{
            transform: `scale(${canvasZoom})`,
            transformOrigin: "center center",
          }}
        >
          <div
            className="infographic-artboard relative shrink-0 overflow-hidden rounded-xl"
            style={{
              width: artboardSize.width,
              height: artboardSize.height,
            }}
            data-design-width={widthPx}
            data-design-height={heightPx}
          >
            <div className="absolute inset-0">{children}</div>
          </div>
        </div>
      </ArtboardDisplayProvider>
    </div>
  );
}
