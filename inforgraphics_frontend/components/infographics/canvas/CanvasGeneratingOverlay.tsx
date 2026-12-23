"use client";

import { useLayoutSessionStore } from "@/stores/layoutSessionStore";
import { useGenerationSessionStore } from "@/stores/generationSessionStore";
import { Shimmer } from "@/components/ai/shimmer";
import { Loader } from "@/components/ai/loader";

type CanvasGeneratingOverlayProps = {
  children: React.ReactNode;
};

export function CanvasGeneratingOverlay({ children }: CanvasGeneratingOverlayProps) {
  const phase = useGenerationSessionStore((s) => s.phase);
  const scaffoldReady = useGenerationSessionStore((s) => s.scaffoldReady);
  const showGrid = useLayoutSessionStore((s) => s.showGrid);

  const isGenerating =
    (phase === "strategy" || phase === "layout_plan") && !scaffoldReady;

  return (
    <div className="relative h-full w-full">
      {children}
      {isGenerating && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-background/70 backdrop-blur-[1px]">
          <Loader size={24} />
          <Shimmer duration={1.5}>Generating layout…</Shimmer>
          {showGrid && (
            <p className="text-muted-foreground text-xs">
              Strategy and spatial plan in progress
            </p>
          )}
        </div>
      )}
    </div>
  );
}
