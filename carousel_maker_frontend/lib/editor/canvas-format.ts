/** Canonical export dimensions — aspect ratio only; preview scales from these. */
export type CanvasFormatId = 'linkedin-4-5' | 'square-1-1';

export interface CanvasFormatDefinition {
  id: CanvasFormatId;
  label: string;
  /** Design canvas width in px (export resolution). */
  designWidth: number;
  /** Design canvas height in px (export resolution). */
  designHeight: number;
  /** width / height — used for preview sizing. */
  aspectRatio: number;
}

export const CANVAS_FORMATS: Record<CanvasFormatId, CanvasFormatDefinition> = {
  'linkedin-4-5': {
    id: 'linkedin-4-5',
    label: 'LinkedIn (4:5, Recommended)',
    designWidth: 1080,
    designHeight: 1350,
    aspectRatio: 1080 / 1350,
  },
  'square-1-1': {
    id: 'square-1-1',
    label: 'Square (1:1)',
    designWidth: 1080,
    designHeight: 1080,
    aspectRatio: 1,
  },
};

export const DEFAULT_CANVAS_FORMAT_ID: CanvasFormatId = 'linkedin-4-5';

export function getCanvasFormat(id: CanvasFormatId): CanvasFormatDefinition {
  return CANVAS_FORMATS[id];
}

export interface SlidePreviewSize {
  width: number;
  height: number;
}

/**
 * Maximize slide preview inside the current canvas viewport (preserves aspect ratio).
 * Recalculates when the inspector opens — uses the reduced canvas area, not a smaller scale factor.
 */
export function computeSlidePreviewSize(
  containerWidth: number,
  containerHeight: number,
  aspectRatio: number
): SlidePreviewSize {
  if (containerWidth <= 0 || containerHeight <= 0) {
    const fallbackWidth = 280;
    return { width: fallbackWidth, height: Math.round(fallbackWidth / aspectRatio) };
  }

  const maxHeight = containerHeight * 0.9;
  const maxWidth = containerWidth * 0.88;

  let height = maxHeight;
  let width = height * aspectRatio;

  if (width > maxWidth) {
    width = maxWidth;
    height = width / aspectRatio;
  }

  const minWidth = containerWidth < 640 ? 200 : 240;
  const maxCap =
    containerWidth >= 1536 ? 620 : containerWidth >= 1280 ? 560 : containerWidth >= 1024 ? 500 : 440;

  width = Math.min(maxCap, Math.max(minWidth, width));
  height = width / aspectRatio;

  if (height > maxHeight) {
    height = maxHeight;
    width = height * aspectRatio;
  }

  return {
    width: Math.round(width),
    height: Math.round(height),
  };
}
