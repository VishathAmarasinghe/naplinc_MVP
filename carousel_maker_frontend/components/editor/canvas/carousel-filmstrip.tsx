'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import { buildMiddleCounterLabelMap } from '@/lib/editor/middle-slide-counter';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useCanvasSlideSize } from '@/hooks/use-canvas-slide-size';
import { useEditorStore } from '@/store/editor-store';
import { MiddleSlideActionsMenu } from '@/components/editor/canvas/middle-slide-actions-menu';
import { SlideThumbnail } from './slide-thumbnail';

export function CarouselFilmstrip() {
  const slides = useEditorStore((s) => s.slides);
  const activeIndex = useEditorStore((s) => s.activeIndex);
  const selectedSlideId = useEditorStore((s) => s.selectedSlideId);
  const canvasFormatId = useEditorStore((s) => s.canvasFormatId);
  const selectSlideByIndex = useEditorStore((s) => s.selectSlideByIndex);
  const goToNext = useEditorStore((s) => s.goToNext);
  const goToPrevious = useEditorStore((s) => s.goToPrevious);

  const viewportRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);

  const slideSize = useCanvasSlideSize(viewportRef, canvasFormatId);

  const middleCounterLabelBySlideId = useMemo(
    () => buildMiddleCounterLabelMap(slides),
    [slides]
  );

  const scrollToIndex = useCallback((index: number, behavior: ScrollBehavior = 'smooth') => {
    const node = slideRefs.current[index];
    node?.scrollIntoView({ behavior, inline: 'center', block: 'nearest' });
  }, []);

  useEffect(() => {
    scrollToIndex(activeIndex);
  }, [activeIndex, slideSize.width, scrollToIndex]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goToPrevious();
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        goToNext();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goToNext, goToPrevious]);

  const canGoPrev = activeIndex > 0;
  const canGoNext = activeIndex < slides.length - 1;
  const sidePadding = `max(1rem, calc(50% - ${slideSize.width / 2}px))`;

  return (
    <div
      ref={viewportRef}
      className="relative flex min-h-0 flex-1 flex-col"
      style={
        {
          '--slide-width': `${slideSize.width}px`,
          '--slide-height': `${slideSize.height}px`,
        } as React.CSSProperties
      }
    >
      <div
        className="absolute inset-0 opacity-40"
        style={{
          backgroundImage:
            'radial-gradient(circle, hsl(var(--border)) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
        aria-hidden
      />

      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center px-2 py-4 sm:px-4 sm:py-6">
        <div
          className={cn(
            'flex w-full max-w-full items-stretch overflow-x-auto overflow-y-visible pb-4 pt-11',
            'snap-x snap-mandatory scroll-smooth',
            '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
          )}
          style={{
            gap: 0,
            paddingLeft: sidePadding,
            paddingRight: sidePadding,
          }}
        >
          {slides.map((slide, index) => {
            const isSelected = slide.id === selectedSlideId;
            const isActive = index === activeIndex;
            const isMiddle = slide.category === 'middle';
            const showMiddleActions = isMiddle && (isActive || isSelected);
            const slideScale = slideSize.width / 1080;

            return (
              <div
                key={slide.id}
                ref={(el) => {
                  slideRefs.current[index] = el;
                }}
                className={cn(
                  'group/slide relative snap-center shrink-0',
                  isMiddle && 'overflow-visible'
                )}
                style={{
                  width: slideSize.width,
                  marginLeft: index === 0 ? 0 : -2,
                }}
              >
                <SlideThumbnail
                  slide={slide}
                  width={slideSize.width}
                  height={slideSize.height}
                  counterLabel={middleCounterLabelBySlideId.get(slide.id)}
                  isSelected={isSelected}
                  isActive={isActive}
                  onSelect={() => selectSlideByIndex(index)}
                />
                {isMiddle ? (
                  <MiddleSlideActionsMenu
                    slideId={slide.id}
                    scale={slideScale}
                    className={cn(
                      'opacity-0 transition-opacity duration-150',
                      'group-hover/slide:opacity-100',
                      showMiddleActions && 'opacity-100'
                    )}
                  />
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-between px-3 sm:bottom-4 sm:px-4">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="pointer-events-auto size-9 rounded-full bg-card shadow-md"
            disabled={!canGoPrev}
            onClick={() => goToPrevious()}
            aria-label="Previous slide"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="pointer-events-auto size-9 rounded-full bg-card shadow-md"
            disabled={!canGoNext}
            onClick={() => goToNext()}
            aria-label="Next slide"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>

        <p className="mt-1 text-xs text-muted-foreground">
          Slide {activeIndex + 1} of {slides.length}
          {selectedSlideId ? ' · Inspector open' : ' · Click a slide to edit'}
        </p>
      </div>
    </div>
  );
}
