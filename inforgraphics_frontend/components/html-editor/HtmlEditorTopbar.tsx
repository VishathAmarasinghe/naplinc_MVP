"use client";

import { Download } from "lucide-react";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { useHtmlCanvasSessionStore } from "@/stores/htmlCanvasSessionStore";
import { HtmlCanvasZoomControls } from "./HtmlCanvasZoomControls";

export function HtmlEditorTopbar() {
  const title = useHtmlCanvasSessionStore((s) => s.title);
  const editMode = useHtmlCanvasSessionStore((s) => s.editMode);
  const setEditMode = useHtmlCanvasSessionStore((s) => s.setEditMode);
  const loaded = useHtmlCanvasSessionStore((s) => s.loaded);
  const exportComposedHtml = useHtmlCanvasSessionStore((s) => s.exportComposedHtml);
  const headerTemplateId = useHtmlCanvasSessionStore((s) => s.headerTemplateId);

  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border bg-background px-4">
      <h2 className="min-w-0 flex-1 truncate text-sm font-medium">{title}</h2>

      <div className="flex items-center gap-2">
        {headerTemplateId ? (
          <span className="hidden font-mono text-[10px] text-muted-foreground lg:inline">
            {headerTemplateId}
          </span>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 text-xs"
          disabled={!loaded}
          onClick={() => exportComposedHtml()}
        >
          <Download className="mr-1 h-3.5 w-3.5" />
          Export HTML
        </Button>
        <Button
          type="button"
          size="sm"
          variant={editMode ? "secondary" : "outline"}
          className="h-8 text-xs"
          onClick={() => setEditMode(!editMode)}
        >
          {editMode ? "Edit mode: On" : "Edit mode: Off"}
        </Button>
        <HtmlCanvasZoomControls />
        <TooltipProvider>
          <ThemeToggle />
        </TooltipProvider>
      </div>
    </header>
  );
}
