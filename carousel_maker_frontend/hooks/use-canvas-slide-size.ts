'use client';

import { useEffect, useState } from 'react';
import type { RefObject } from 'react';
import {
  computeSlidePreviewSize,
  getCanvasFormat,
  type CanvasFormatId,
  type SlidePreviewSize,
} from '@/lib/editor/canvas-format';

const DEFAULT_SIZE: SlidePreviewSize = { width: 280, height: 350 };

/**
 * Sizes slides from the canvas viewport. When the inspector opens, the viewport
 * shrinks and this hook recalculates so the active slide still fills available space.
 */
export function useCanvasSlideSize(
  containerRef: RefObject<HTMLElement | null>,
  formatId: CanvasFormatId
): SlidePreviewSize {
  const [size, setSize] = useState<SlidePreviewSize>(DEFAULT_SIZE);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const format = getCanvasFormat(formatId);

    const update = () => {
      const rect = element.getBoundingClientRect();
      setSize(computeSlidePreviewSize(rect.width, rect.height, format.aspectRatio));
    };

    update();

    const observer = new ResizeObserver(update);
    observer.observe(element);

    return () => observer.disconnect();
  }, [containerRef, formatId]);

  return size;
}
