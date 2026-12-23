"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { useArtboardDisplaySize } from "@/hooks/useArtboardDisplaySize";
import { useIframeInspectorBridge } from "@/hooks/useIframeInspectorBridge";
import { cn } from "@/lib/utils";
import {
  getHtmlCanvasDimensions,
  useHtmlCanvasSessionStore,
} from "@/stores/htmlCanvasSessionStore";
import { ArtboardScaledFrame } from "@/components/html-canvas/ArtboardScaledFrame";
import { HtmlCanvasGeneratingOverlay } from "./HtmlCanvasGeneratingOverlay";

export function HtmlCanvasStage() {
  const preset = useHtmlCanvasSessionStore((s) => s.preset);
  const editMode = useHtmlCanvasSessionStore((s) => s.editMode);
  const canvasZoom = useHtmlCanvasSessionStore((s) => s.canvasZoom);
  const setCanvasZoom = useHtmlCanvasSessionStore((s) => s.setCanvasZoom);
  const html = useHtmlCanvasSessionStore((s) => s.html);
  const css = useHtmlCanvasSessionStore((s) => s.css);
  const designOverrideCss = useHtmlCanvasSessionStore(
    (s) => s.designOverrideCss
  );
  const fontLinkHref = useHtmlCanvasSessionStore((s) => s.fontLinkHref);
  const buildSrcdoc = useHtmlCanvasSessionStore((s) => s.buildSrcdoc);
  const loaded = useHtmlCanvasSessionStore((s) => s.loaded);
  const loadFixture = useHtmlCanvasSessionStore((s) => s.loadFixture);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  useIframeInspectorBridge(iframeRef);

  const workspaceRef = useRef<HTMLDivElement>(null);
  const artboardSize = useArtboardDisplaySize(workspaceRef, preset);
  const { widthPx, heightPx } = getHtmlCanvasDimensions(preset);

  useEffect(() => {
    if (!loaded) {
      void loadFixture().catch(() => {
        /* fixture optional */
      });
    }
  }, [loaded, loadFixture]);

  const srcdoc = useMemo(
    () => buildSrcdoc(),
    [buildSrcdoc, html, css, preset, editMode, designOverrideCss, fontLinkHref]
  );

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe || !srcdoc) return;
    // Assign via DOM to avoid React "script tag in render" warnings from edit scripts.
    iframe.srcdoc = srcdoc;
  }, [srcdoc]);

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
        "infographic-canvas-workspace flex min-h-0 flex-1 items-center justify-center overflow-auto p-6 lg:p-8"
      )}
      onWheel={handleWheel}
    >
      <div
        className="flex max-h-full max-w-full items-center justify-center transition-transform duration-150 ease-out"
        style={{
          transform: `scale(${canvasZoom})`,
          transformOrigin: "center center",
        }}
      >
        <HtmlCanvasGeneratingOverlay>
          <ArtboardScaledFrame
            designWidth={widthPx}
            designHeight={heightPx}
            displayW={artboardSize.width}
            displayH={artboardSize.height}
            scale={artboardSize.displayScale}
            className="rounded-xl border border-border bg-background shadow-sm"
          >
            {srcdoc ? (
              <iframe
                ref={iframeRef}
                title="HTML design canvas"
                sandbox={
                  editMode
                    ? "allow-same-origin allow-scripts"
                    : "allow-same-origin"
                }
                width={widthPx}
                height={heightPx}
                className="block border-0"
                style={{ width: widthPx, height: heightPx }}
              />
            ) : (
              <div
                className="flex items-center justify-center bg-muted/30 text-sm text-muted-foreground"
                style={{ width: widthPx, height: heightPx }}
              >
                Loading HTML canvas…
              </div>
            )}
          </ArtboardScaledFrame>
        </HtmlCanvasGeneratingOverlay>
      </div>
    </div>
  );
}
