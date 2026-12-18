'use client';

import { useEffect, useRef } from 'react';
import {
  FONT_SCALE_SLIDER_MIN,
} from '@/lib/editor/slide-typography';
import { useCarouselDocumentStore } from '@/store/carousel-document-store';
import { useSlideTypographyStore } from '@/store/slide-typography-store';

/** Global text scale reduction per overflow step (matches sidebar %). */
export const SLIDE_AUTOFIT_SHRINK_STEP = 5;

const OVERFLOW_TOLERANCE_PX = 2;
const MAX_SHRINK_STEPS = 12;

function shrinkGlobalTextScale(): boolean {
  const typography = useSlideTypographyStore.getState();
  const next = Math.max(
    FONT_SCALE_SLIDER_MIN,
    typography.scalePercent - SLIDE_AUTOFIT_SHRINK_STEP
  );
  if (next >= typography.scalePercent) return false;

  typography.setScalePercent(next);

  const docStore = useCarouselDocumentStore.getState();
  const { document } = docStore;
  docStore.patchDocument({
    theme: {
      ...document.theme,
      typography: {
        ...document.theme.typography,
        scalePercent: next,
      },
    },
  });

  return true;
}

function isContentOverflowingSlide(
  slideEl: HTMLElement,
  contentEl: HTMLElement
): boolean {
  const slide = slideEl.getBoundingClientRect();
  const content = contentEl.getBoundingClientRect();

  return (
    content.top < slide.top - OVERFLOW_TOLERANCE_PX ||
    content.bottom > slide.bottom + OVERFLOW_TOLERANCE_PX
  );
}

/**
 * When active slide content exceeds top/bottom bounds, reduce global scalePercent by 5
 * (all text: tagline, title, body, swipe) until it fits or min scale is reached.
 */
export function useSlideContentAutofit(
  slideRef: React.RefObject<HTMLElement | null>,
  contentRef: React.RefObject<HTMLElement | null>,
  enabled: boolean,
  /** Changes when slide text or scale updates — triggers remeasure. */
  measureKey: string
): void {
  const rafRef = useRef<number>(0);

  useEffect(() => {
    if (!enabled) return;

    const measureAndFit = () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        const slideEl = slideRef.current;
        const contentEl = contentRef.current;
        if (!slideEl || !contentEl) return;

        let steps = 0;
        const fitLoop = () => {
          if (steps >= MAX_SHRINK_STEPS) return;
          if (!isContentOverflowingSlide(slideEl, contentEl)) return;
          if (shrinkGlobalTextScale()) {
            steps += 1;
            requestAnimationFrame(fitLoop);
          }
        };
        fitLoop();
      });
    };

    measureAndFit();

    const slideEl = slideRef.current;
    const contentEl = contentRef.current;
    if (!slideEl || !contentEl) return;

    const observer = new ResizeObserver(measureAndFit);
    observer.observe(slideEl);
    observer.observe(contentEl);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(rafRef.current);
    };
  }, [enabled, measureKey, slideRef, contentRef]);
}
