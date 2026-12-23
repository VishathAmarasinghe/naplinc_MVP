"use client";

import { useHtmlDesignSync } from "@/hooks/useHtmlDesignSync";
import { useGenerationProjectLink } from "@/hooks/useGenerationProjectLink";
import { useHtmlProjectHydration } from "@/hooks/useHtmlProjectHydration";
import { HtmlSettingsSidebar } from "./HtmlSettingsSidebar";
import { HtmlEditorTopbar } from "./HtmlEditorTopbar";
import { HtmlCanvasStage } from "./HtmlCanvasStage";
import { HtmlRightChatDrawer } from "./HtmlRightChatDrawer";

export function HtmlEditorShell() {
  useHtmlDesignSync();
  useGenerationProjectLink();
  useHtmlProjectHydration();

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background">
      <HtmlSettingsSidebar />
      <main className="flex min-w-0 flex-1 flex-col bg-muted/30">
        <HtmlEditorTopbar />
        <HtmlCanvasStage />
      </main>
      <HtmlRightChatDrawer />
    </div>
  );
}
