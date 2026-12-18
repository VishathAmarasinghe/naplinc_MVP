"use client";

import { LeftSidebar } from "./LeftSidebar";
import { RightChatDrawer } from "./RightChatDrawer";
import { EditorTopbar } from "./EditorTopbar";
import { CanvasStage } from "../canvas/CanvasStage";
import { CanvasRenderer } from "../canvas/CanvasRenderer";
import { useDesignCompileSync } from "@/hooks/useDesignCompileSync";
import { useLayoutSessionStore } from "@/stores/layoutSessionStore";

export function EditorShell() {
  useDesignCompileSync();
  const renderDocument = useLayoutSessionStore((s) => s.renderDocument);
  const showGrid = useLayoutSessionStore((s) => s.showGrid);
  const showSafeArea = useLayoutSessionStore((s) => s.showSafeArea);
  const showSectionDebug = useLayoutSessionStore((s) => s.showSectionDebug);
  const preset = useLayoutSessionStore((s) => s.layoutDocument.meta.canvasPreset);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background">
      <LeftSidebar />
      <main className="flex min-w-0 flex-1 flex-col bg-muted/30">
        <EditorTopbar />
        <CanvasStage preset={preset}>
          <CanvasRenderer
            renderDocument={renderDocument}
            showGrid={showGrid}
            showSafeAreaGuide={showSafeArea}
            showSectionDebug={showSectionDebug}
          />
        </CanvasStage>
      </main>
      <RightChatDrawer />
    </div>
  );
}
