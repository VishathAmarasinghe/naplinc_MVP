'use client';

import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { IntroInspectorSection } from '@/components/editor/right-inspector/intro/intro-inspector-section';
import { MiddleInspectorSection } from '@/components/editor/right-inspector/middle/middle-inspector-section';
import { OutroInspectorSection } from '@/components/editor/right-inspector/outro/outro-inspector-section';
import { isBookendCategory } from '@/lib/editor/bookend-slide';
import { useEditorStore, useSelectedSlide } from '@/store/editor-store';

export function SlideInspector() {
  const selectedSlide = useSelectedSlide();
  const clearSelection = useEditorStore((s) => s.clearSelection);

  if (!selectedSlide) {
    return null;
  }

  const categoryLabel =
    selectedSlide.category === 'intro'
      ? 'Intro'
      : selectedSlide.category === 'outro'
        ? 'Outro'
        : 'Middle';

  const isBookend = isBookendCategory(selectedSlide.category);

  return (
    <aside
      className="flex h-full w-[min(100vw,320px)] shrink-0 flex-col border-l border-border bg-card animate-in slide-in-from-right-4 duration-200"
      aria-label="Slide inspector"
    >
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Slide Inspector</h2>
          <p className="text-xs text-muted-foreground">
            {categoryLabel} · {selectedSlide.type.replace(/_/g, ' ')}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8"
          onClick={clearSelection}
          aria-label="Close inspector"
        >
          <X className="size-4" />
        </Button>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-5 p-4">
          {isBookend ? (
            selectedSlide.category === 'outro' ? (
              <OutroInspectorSection slide={selectedSlide} />
            ) : (
              <IntroInspectorSection slide={selectedSlide} />
            )
          ) : (
            <MiddleInspectorSection slide={selectedSlide} />
          )}
        </div>
      </ScrollArea>
    </aside>
  );
}
