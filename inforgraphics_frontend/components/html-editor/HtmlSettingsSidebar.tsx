"use client";

import { useEffect } from "react";
import { LayoutGrid } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SidebarSection } from "@/components/infographics/layout/SidebarSection";
import { LinkedInPostTypeSelector } from "@/components/infographics/canvas/LinkedInPostTypeSelector";
import { ColorPalettePanel } from "@/components/infographics/sidebar/color-palette/ColorPalettePanel";
import { TextSettingsPanel } from "@/components/infographics/sidebar/text-settings/TextSettingsPanel";
import { TextInspectorPanel } from "@/components/html-editor/inspector/TextInspectorPanel";
import { HeaderTemplatePickerPanel } from "@/components/html-editor/HeaderTemplatePickerPanel";
import { DivInspectorPanel } from "@/components/html-editor/inspector/container/DivInspectorPanel";
import { CANVAS_DISPLAY } from "@/lib/constants/canvas";
import { useHtmlCanvasSessionStore } from "@/stores/htmlCanvasSessionStore";

export function HtmlSettingsSidebar() {
  const preset = useHtmlCanvasSessionStore((s) => s.preset);
  const setPreset = useHtmlCanvasSessionStore((s) => s.setPreset);
  const loadFixture = useHtmlCanvasSessionStore((s) => s.loadFixture);
  const loaded = useHtmlCanvasSessionStore((s) => s.loaded);
  const selection = useHtmlCanvasSessionStore((s) => s.selection);

  useEffect(() => {
    if (!loaded) {
      void loadFixture().catch(() => {
        /* keep empty canvas if fixture missing */
      });
    }
  }, [loaded, loadFixture]);

  const { widthPx, heightPx } = CANVAS_DISPLAY[preset];

  return (
    <aside className="flex h-full w-[min(100vw,280px)] shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
      {!selection ? (
        <>
          <div className="flex items-center gap-2 border-b border-sidebar-border px-4 py-3">
            <LayoutGrid className="h-5 w-5 shrink-0 text-sidebar-primary" />
            <div className="min-w-0">
              <h1 className="text-sm font-semibold leading-none">Infographics</h1>
              <p className="text-[10px] text-muted-foreground">Document</p>
            </div>
          </div>

          <ScrollArea className="min-h-0 flex-1">
            <div className="px-4 pt-3">
              <SidebarSection title="Canvas" defaultOpen>
                <LinkedInPostTypeSelector value={preset} onChange={setPreset} />
                <p className="text-[10px] text-muted-foreground">
                  {widthPx} × {heightPx}px
                </p>
                <p className="text-[10px] leading-relaxed text-muted-foreground">
                  Click a block to edit fill and layout. Double-click text to
                  edit typography.
                </p>
              </SidebarSection>

              <HeaderTemplatePickerPanel />

              <ColorPalettePanel />

              <TextSettingsPanel />
            </div>
          </ScrollArea>
        </>
      ) : (
        <ScrollArea className="min-h-0 flex-1">
          {selection.kind === "container" ? (
            <DivInspectorPanel snapshot={selection} />
          ) : (
            <TextInspectorPanel snapshot={selection} />
          )}
        </ScrollArea>
      )}
    </aside>
  );
}
