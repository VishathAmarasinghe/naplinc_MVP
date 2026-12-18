'use client';

import { FolderOpen, Shuffle, Sparkles, Upload } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { ThemeToggle } from '@/components/app-shell/theme-toggle';
import { ColorPalettePanel } from '@/components/editor/left-sidebar/color-palette/color-palette-panel';
import { CanvasFormatSelect } from '@/components/editor/left-sidebar/canvas-format-select';
import { TextSettingsPanel } from '@/components/editor/left-sidebar/text-settings/text-settings-panel';
import { BackgroundEffectsPanel } from '@/components/editor/left-sidebar/background-effects/background-effects-panel';
import { CounterCornersPanel } from '@/components/editor/left-sidebar/counter-corners/counter-corners-panel';
import { HandleIntroPanel } from '@/components/editor/left-sidebar/handle-intro/handle-intro-panel';

export function EditorLeftSidebar() {
  return (
    <aside className="flex h-full w-[min(100vw,360px)] shrink-0 flex-col border-r border-border bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <Sparkles className="size-4 shrink-0 text-primary" />
          <span className="truncate text-sm font-semibold text-foreground">
            Carousel Generator
          </span>
          <Badge variant="secondary" className="shrink-0 text-[10px]">
            Beta
          </Badge>
        </div>
        <ThemeToggle />
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-4 p-4">
          <Button className="w-full gap-2" size="sm">
            <Sparkles className="size-4" />
            Generate Carousel
          </Button>

          <div className="relative flex items-center py-1">
            <Separator className="flex-1" />
            <span className="px-3 text-xs text-muted-foreground">or</span>
            <Separator className="flex-1" />
          </div>

          <Button variant="secondary" className="w-full gap-2" size="sm">
            <Upload className="size-4" />
            Import Carousel
          </Button>

          <Separator />

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">Template Settings</h2>
              <button
                type="button"
                className="flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Surprise Me
                <Shuffle className="size-3" />
              </button>
            </div>

            <CanvasFormatSelect />

            <Button
              variant="secondary"
              className="h-auto w-full justify-start gap-2 py-2.5"
              size="sm"
            >
              <FolderOpen className="size-4 shrink-0" />
              Select Template
            </Button>
          </section>

          <ColorPalettePanel />

          <TextSettingsPanel />

          <BackgroundEffectsPanel />

          <CounterCornersPanel />

          <HandleIntroPanel />
        </div>
      </ScrollArea>
    </aside>
  );
}
