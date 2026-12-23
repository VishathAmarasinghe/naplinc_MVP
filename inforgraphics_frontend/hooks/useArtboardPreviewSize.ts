"use client";

import { useEffect, useState, type RefObject } from "react";
import {
  computeArtboardPreviewSize,
  type ArtboardPreviewSize,
} from "@/lib/canvas/artboardPreviewSize";

const FALLBACK: ArtboardPreviewSize = {
  displayW: 520,
  displayH: 520,
  scale: 520 / 1080,
};

export function useArtboardPreviewSize(
  containerRef: RefObject<HTMLElement | null>,
  designWidth: number,
  designHeight: number,
  maxDisplayWidth = 520
): ArtboardPreviewSize {
  const [size, setSize] = useState<ArtboardPreviewSize>(() =>
    computeArtboardPreviewSize(0, designWidth, designHeight, maxDisplayWidth)
  );

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const update = () => {
      const width = element.getBoundingClientRect().width;
      setSize(
        computeArtboardPreviewSize(
          width,
          designWidth,
          designHeight,
          maxDisplayWidth
        )
      );
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [containerRef, designWidth, designHeight, maxDisplayWidth]);

  return size;
}

export { FALLBACK as ARTBOARD_PREVIEW_FALLBACK };
