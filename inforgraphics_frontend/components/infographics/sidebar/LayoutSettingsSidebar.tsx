"use client";

import { useEffect, useState } from "react";
import { FileJson, LayoutGrid, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SidebarSection } from "../layout/SidebarSection";
import { SliderControl } from "../layout/SliderControl";
import { LinkedInPostTypeSelector } from "../canvas/LinkedInPostTypeSelector";
import { DEFAULT_ICON_COLOR } from "@/lib/icons/iconServer";
import { useLayoutSessionStore } from "@/stores/layoutSessionStore";
import { CardPresetsPanel } from "./CardPresetsPanel";
import { ColorPalettePanel } from "./color-palette/ColorPalettePanel";
import { IconLibraryPanel } from "./IconLibraryPanel";
import { RegenerateDesignButton } from "./RegenerateDesignButton";
import { StoryArchetypeBadge } from "./StoryArchetypeBadge";
import { TextSettingsPanel } from "./text-settings/TextSettingsPanel";
import { useDesignThemeStore } from "@/stores/designThemeStore";
import { Input } from "@/components/ui/input";

export function LayoutSettingsSidebar() {
  const layoutDocument = useLayoutSessionStore((s) => s.layoutDocument);
  const loadFixture = useLayoutSessionStore((s) => s.loadFixture);
  const resetDocument = useLayoutSessionStore((s) => s.resetDocument);
  const setCanvasPreset = useLayoutSessionStore((s) => s.setCanvasPreset);
  const setSafeArea = useLayoutSessionStore((s) => s.setSafeArea);
  const setSafeAreaUniform = useLayoutSessionStore((s) => s.setSafeAreaUniform);
  const setGridGutter = useLayoutSessionStore((s) => s.setGridGutter);
  const setGridRows = useLayoutSessionStore((s) => s.setGridRows);
  const recompile = useLayoutSessionStore((s) => s.recompile);
  const insertIcon = useLayoutSessionStore((s) => s.insertIcon);
  const themePrimary = useDesignThemeStore((s) => s.tokens.primary);
  const [iconColor, setIconColor] = useState(DEFAULT_ICON_COLOR);

  useEffect(() => {
    setIconColor(themePrimary);
  }, [themePrimary]);

  const { safeArea, grid } = layoutDocument.canvas;
  const uniformMargin = safeArea.top;

  useEffect(() => {
    void loadFixture().catch(() => {
      /* keep default document if fixture missing */
    });
  }, [loadFixture]);

  return (
    <aside className="flex h-full w-[min(100vw,280px)] shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
      <div className="flex items-center gap-2 border-b border-sidebar-border px-4 py-3">
        <LayoutGrid className="h-5 w-5 shrink-0 text-sidebar-primary" />
        <div className="min-w-0">
          <h1 className="text-sm font-semibold leading-none">Infographics</h1>
          <p className="text-[10px] text-muted-foreground">Layout compiler</p>
        </div>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="px-4 pt-3">
          <div className="flex gap-2 pb-3">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="flex-1 text-xs"
              onClick={() => loadFixture()}
            >
              <FileJson className="mr-1 h-3.5 w-3.5" />
              Load JSON
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="text-xs"
              onClick={() => resetDocument()}
              aria-label="Reset layout"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          </div>

          <SidebarSection title="Canvas" defaultOpen>
          <StoryArchetypeBadge />

          <RegenerateDesignButton />

          <LinkedInPostTypeSelector
            value={layoutDocument.meta.canvasPreset}
            onChange={setCanvasPreset}
          />
            <p className="text-[10px] text-muted-foreground">
              {layoutDocument.canvas.widthPx} × {layoutDocument.canvas.heightPx}px
            </p>
          </SidebarSection>

          <ColorPalettePanel />

          <TextSettingsPanel />

          <SidebarSection title="Safe area (margins)" defaultOpen>
            <p className="text-[10px] leading-relaxed text-muted-foreground">
              Keeps content away from canvas edges. Adjust per side or use uniform
              margin.
            </p>
            <SliderControl
              id="margin-uniform"
              label="All sides"
              value={uniformMargin}
              min={0}
              max={120}
              onChange={setSafeAreaUniform}
            />
            <SliderControl
              id="margin-top"
              label="Top"
              value={safeArea.top}
              min={0}
              max={120}
              onChange={(v) => setSafeArea({ top: v })}
            />
            <SliderControl
              id="margin-right"
              label="Right"
              value={safeArea.right}
              min={0}
              max={120}
              onChange={(v) => setSafeArea({ right: v })}
            />
            <SliderControl
              id="margin-bottom"
              label="Bottom"
              value={safeArea.bottom}
              min={0}
              max={120}
              onChange={(v) => setSafeArea({ bottom: v })}
            />
            <SliderControl
              id="margin-left"
              label="Left"
              value={safeArea.left}
              min={0}
              max={120}
              onChange={(v) => setSafeArea({ left: v })}
            />
          </SidebarSection>

          <SidebarSection title="Grid" defaultOpen={false}>
            <SliderControl
              id="grid-gutter"
              label="Column gutter"
              value={grid.gutter}
              min={0}
              max={48}
              onChange={setGridGutter}
            />
            <SliderControl
              id="grid-rows"
              label="Rows"
              value={grid.rows}
              min={12}
              max={48}
              step={1}
              unit=""
              onChange={setGridRows}
            />
            <p className="text-[10px] text-muted-foreground">
              Columns: {grid.columns} (fixed for v1)
            </p>
          </SidebarSection>

          <SidebarSection title="Cards" defaultOpen={false}>
            <CardPresetsPanel />
          </SidebarSection>

          <SidebarSection title="Icons" defaultOpen={false}>
            <p className="text-[10px] leading-relaxed text-muted-foreground">
              Browse Iconify collections from icons-server. Put icons inside{" "}
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-[9px]">
                type: &quot;frame&quot;
              </code>{" "}
              children (with{" "}
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-[9px]">
                background
              </code>
              ,{" "}
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-[9px]">
                subgrid
              </code>
              ). Use{" "}
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-[9px]">
                kind: &quot;icon&quot;
              </code>{" "}
              with{" "}
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-[9px]">
                icon.prefix
              </code>
              /{" "}
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-[9px]">
                icon.name
              </code>
              .
            </p>
            <div className="space-y-1.5">
              <label
                htmlFor="icon-color"
                className="text-[10px] font-medium text-muted-foreground"
              >
                Icon color
              </label>
              <div className="flex gap-2">
                <input
                  type="color"
                  id="icon-color-swatch"
                  value={iconColor}
                  onChange={(e) => setIconColor(e.target.value)}
                  className="h-8 w-10 shrink-0 cursor-pointer rounded border border-input bg-background p-0.5"
                  aria-label="Icon color swatch"
                />
                <Input
                  id="icon-color"
                  value={iconColor}
                  onChange={(e) => setIconColor(e.target.value)}
                  className="h-8 font-mono text-xs"
                  placeholder="#111111"
                />
              </div>
            </div>
            <IconLibraryPanel
              iconColor={iconColor}
              onSelectIcon={(prefix, name) =>
                insertIcon({ prefix, name, color: iconColor })
              }
            />
          </SidebarSection>

          <SidebarSection title="Document" defaultOpen={false}>
            <p className="text-xs font-medium text-foreground">
              {layoutDocument.meta.title}
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="w-full text-xs"
              onClick={() => recompile()}
            >
              Recompile layout
            </Button>
          </SidebarSection>
        </div>
      </ScrollArea>
    </aside>
  );
}
