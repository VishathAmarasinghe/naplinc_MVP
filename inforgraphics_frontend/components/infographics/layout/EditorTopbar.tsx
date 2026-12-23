"use client";

import Link from "next/link";
import { PanelLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CanvasZoomControls } from "../canvas/CanvasZoomControls";
import { useLayoutSessionStore } from "@/stores/layoutSessionStore";

export function EditorTopbar() {
  const title = useLayoutSessionStore((s) => s.layoutDocument.meta.title);
  const showGrid = useLayoutSessionStore((s) => s.showGrid);
  const showSafeArea = useLayoutSessionStore((s) => s.showSafeArea);
  const showSectionDebug = useLayoutSessionStore((s) => s.showSectionDebug);
  const setShowGrid = useLayoutSessionStore((s) => s.setShowGrid);
  const setShowSafeArea = useLayoutSessionStore((s) => s.setShowSafeArea);
  const setShowSectionDebug = useLayoutSessionStore((s) => s.setShowSectionDebug);

  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border bg-background px-4">
      <h2 className="min-w-0 flex-1 truncate text-sm font-medium">{title}</h2>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={showSafeArea ? "secondary" : "outline"}
          className="h-8 text-xs"
          onClick={() => setShowSafeArea(!showSafeArea)}
        >
          Margins
        </Button>
        <Button
          type="button"
          size="sm"
          variant={showSectionDebug ? "secondary" : "outline"}
          className="h-8 text-xs"
          onClick={() => setShowSectionDebug(!showSectionDebug)}
        >
          Sections
        </Button>
        <Button
          type="button"
          size="sm"
          variant={showGrid ? "secondary" : "outline"}
          className="h-8 text-xs"
          onClick={() => setShowGrid(!showGrid)}
        >
          <PanelLeft className="mr-1 h-3.5 w-3.5" />
          Grid
        </Button>
        <CanvasZoomControls />
        <TooltipProvider>
          <ThemeToggle />
        </TooltipProvider>
        <Button asChild size="sm" variant="outline" className="h-8 text-xs">
          <Link href="/">HTML editor</Link>
        </Button>
      </div>
    </header>
  );
}
