'use client';

import { useEffect } from 'react';
import { CarouselFilmstrip } from '@/components/editor/canvas/carousel-filmstrip';
import { EditorLeftSidebar } from '@/components/editor/left-sidebar/editor-left-sidebar';
import { SlideInspector } from '@/components/editor/right-inspector/slide-inspector';
import { TextFormatToolbar } from '@/components/editor/text-editing/text-format-toolbar';
import { useGoogleFontsLoader } from '@/hooks/use-google-fonts';
import { useEditorStore } from '@/store/editor-store';
import { initializeCarouselDocumentBridge } from '@/lib/editor/carousel-document/bridge';
import { useSlideTextEditStore } from '@/store/slide-text-edit-store';
import { useSlideThemeStore } from '@/store/slide-theme-store';
import { cn } from '@/lib/utils';

export function EditorShell() {
  useGoogleFontsLoader();
  useEffect(() => {
    initializeCarouselDocumentBridge();
  }, []);

  const selectedSlideId = useEditorStore((s) => s.selectedSlideId);
  const inspectorOpen = Boolean(selectedSlideId);
  const accentColor = useSlideThemeStore((s) => s.accentColor);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      const state = useSlideTextEditStore.getState();
      if (!state.focused && !state.insertPickerOpen && !state.pinnedTarget) return;

      const target = event.target as Node;
      const toolbar = document.getElementById('carousel-text-format-toolbar');
      if (toolbar?.contains(target)) return;

      if ((target as Element).closest?.('[data-carousel-insert-popover]')) return;

      const fields = document.querySelectorAll('[data-slide-text-field]');
      for (const field of fields) {
        if (field.contains(target)) return;
      }

      if (state.insertPickerOpen) {
        useSlideTextEditStore.getState().setInsertPickerOpen(false);
      }

      useSlideTextEditStore.getState().clearFocus();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    }

    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  return (
    <div
      className="flex h-svh w-full overflow-hidden bg-background"
      style={{ ['--slide-accent' as string]: accentColor }}
    >
      <EditorLeftSidebar />

      <main className="relative flex min-w-0 flex-1 flex-col bg-muted/30">
        <TextFormatToolbar />
        <CarouselFilmstrip />
      </main>

      <div
        className={cn(
          'shrink-0 overflow-hidden transition-[width] duration-300 ease-out',
          inspectorOpen ? 'w-[min(100vw,320px)]' : 'w-0'
        )}
      >
        {inspectorOpen ? <SlideInspector /> : null}
      </div>
    </div>
  );
}
