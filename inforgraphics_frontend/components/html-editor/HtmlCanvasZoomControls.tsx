"use client";

import { Minus, Plus, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHtmlCanvasSessionStore } from "@/stores/htmlCanvasSessionStore";

const ZOOM_STEP = 0.1;
const ZOOM_MIN = 0.25;
const ZOOM_MAX = 2;

export function HtmlCanvasZoomControls() {
  const canvasZoom = useHtmlCanvasSessionStore((s) => s.canvasZoom);
  const setCanvasZoom = useHtmlCanvasSessionStore((s) => s.setCanvasZoom);
  const resetCanvasZoom = useHtmlCanvasSessionStore((s) => s.resetCanvasZoom);

  const zoomIn = () =>
    setCanvasZoom(
      Math.min(ZOOM_MAX, Math.round((canvasZoom + ZOOM_STEP) * 100) / 100)
    );
  const zoomOut = () =>
    setCanvasZoom(
      Math.max(ZOOM_MIN, Math.round((canvasZoom - ZOOM_STEP) * 100) / 100)
    );

  return (
    <div className="flex items-center gap-0.5 rounded-md border border-border bg-background/80 p-0.5">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-7 w-7"
        onClick={zoomOut}
        disabled={canvasZoom <= ZOOM_MIN}
        aria-label="Zoom out"
      >
        <Minus className="h-3.5 w-3.5" />
      </Button>
      <button
        type="button"
        className="min-w-[3.25rem] px-1 text-center text-xs font-medium tabular-nums text-muted-foreground hover:text-foreground"
        onClick={resetCanvasZoom}
        title="Reset zoom to 100%"
      >
        {Math.round(canvasZoom * 100)}%
      </button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-7 w-7"
        onClick={zoomIn}
        disabled={canvasZoom >= ZOOM_MAX}
        aria-label="Zoom in"
      >
        <Plus className="h-3.5 w-3.5" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-7 w-7"
        onClick={resetCanvasZoom}
        aria-label="Reset zoom"
      >
        <RotateCcw className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}
