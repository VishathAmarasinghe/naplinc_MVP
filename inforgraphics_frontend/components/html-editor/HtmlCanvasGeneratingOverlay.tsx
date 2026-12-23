"use client";

import { useGenerationSessionStore } from "@/stores/generationSessionStore";
import { useStrategySessionStore } from "@/stores/strategySessionStore";
import { Shimmer } from "@/components/ai/shimmer";
import { Loader } from "@/components/ai/loader";

type HtmlCanvasGeneratingOverlayProps = {
  children: React.ReactNode;
};

export function HtmlCanvasGeneratingOverlay({
  children,
}: HtmlCanvasGeneratingOverlayProps) {
  const pipelinePhase = useGenerationSessionStore((s) => s.phase);
  const scaffoldReady = useGenerationSessionStore((s) => s.scaffoldReady);
  const strategyPhase = useStrategySessionStore((s) => s.phase);

  const isLegacyGenerating =
    (pipelinePhase === "strategy" || pipelinePhase === "compose" || pipelinePhase === "layout_plan") &&
    !scaffoldReady &&
    strategyPhase !== "design";

  const isDesignGenerating = strategyPhase === "design";

  return (
    <div className="relative h-full w-full">
      {children}
      {isLegacyGenerating ? (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-background/70 backdrop-blur-[1px]">
          <Loader size={24} />
          <Shimmer duration={1.5}>
            {pipelinePhase === "compose" ? "Composing templates…" : "Planning content…"}
          </Shimmer>
        </div>
      ) : null}
      {isDesignGenerating ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center pb-3">
          <div className="flex items-center gap-2 rounded-full border border-border bg-background/90 px-3 py-1.5 text-xs text-muted-foreground shadow-sm">
            <Loader size={14} />
            <Shimmer duration={1.5}>Designing infographic…</Shimmer>
          </div>
        </div>
      ) : null}
    </div>
  );
}
