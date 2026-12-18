/** Reference slide width (LinkedIn carousel export size). */
export const SLIDE_REFERENCE_WIDTH = 1080;

/**
 * Inner padding for slide text/chrome at reference size (px).
 * Hero image overlay and background image layers are not inset.
 */
export const SLIDE_CONTENT_PADDING_BASE = 56;

export interface SlideContentPadding {
  px: number;
  py: number;
  /** CSS `padding` shorthand when all sides use px/py. */
  box: string;
  style: {
    paddingTop: number;
    paddingRight: number;
    paddingBottom: number;
    paddingLeft: number;
  };
}

/** Scaled inner padding for slide content (excludes image overlay layers). */
export function getSlideContentPadding(scale: number): SlideContentPadding {
  const px = Math.max(12, Math.round(SLIDE_CONTENT_PADDING_BASE * scale));
  const py = Math.max(12, Math.round(SLIDE_CONTENT_PADDING_BASE * scale));
  return {
    px,
    py,
    box: `${py}px ${px}px`,
    style: {
      paddingTop: py,
      paddingRight: px,
      paddingBottom: py,
      paddingLeft: px,
    },
  };
}
