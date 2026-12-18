"use client";

import { useEffect, useState, type RefObject } from "react";
import { CANVAS_DISPLAY } from "@/lib/constants/canvas";
import {
  computeArtboardDisplaySize,
  type ArtboardDisplaySize,
} from "@/lib/layout/artboardDisplaySize";
import type { CanvasPreset } from "@/types/infographic";

const INITIAL: ArtboardDisplaySize = {
  width: 640,
  height: 640,
  displayScale: 640 / 1080,
};

/**
 * Sizes the editor artboard from the canvas workspace viewport (ResizeObserver).
 */
export function useArtboardDisplaySize(
  containerRef: RefObject<HTMLElement | null>,
  preset: CanvasPreset
): ArtboardDisplaySize {
  const [size, setSize] = useState<ArtboardDisplaySize>(INITIAL);
  const { widthPx, heightPx } = CANVAS_DISPLAY[preset];

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const update = () => {
      const rect = element.getBoundingClientRect();
      setSize(
        computeArtboardDisplaySize(rect.width, rect.height, widthPx, heightPx)
      );
    };

    update();

    const observer = new ResizeObserver(update);
    observer.observe(element);

    return () => observer.disconnect();
  }, [containerRef, preset, widthPx, heightPx]);

  return size;
}
