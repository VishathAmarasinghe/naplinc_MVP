/**
 * LinkedIn feed / post constraints for realistic previews (approximate; LinkedIn may change UI).
 * @see https://www.linkedin.com/help/ — character limits and media guidance vary by surface.
 */

/** Maximum characters in a standard LinkedIn post (including spaces and emojis). */
export const LINKEDIN_POST_CHAR_MAX = 3000;

/** Approximate visible characters before "… see more" on mobile (~2 lines). */
export const LINKEDIN_SEE_MORE_CHARS_MOBILE = 140;

/** Tablet preview uses a midpoint between mobile and desktop cutoffs. */
export const LINKEDIN_SEE_MORE_CHARS_TABLET = 175;

/** Approximate visible characters before "… see more" on desktop (~3–5 lines depending on layout). */
export const LINKEDIN_SEE_MORE_CHARS_DESKTOP = 210;

/** CSS px: common phone logical width; feed card uses nearly full width inside this frame. */
export const PREVIEW_FRAME_WIDTH_MOBILE_PX = 390;

/** CSS px: common tablet content width for split preview. */
export const PREVIEW_FRAME_WIDTH_TABLET_PX = 768;

/**
 * CSS px: approximate main-feed post column width on desktop (not full browser width).
 * LinkedIn centers a narrow column; ~552px is widely cited for the post body column.
 */
export const PREVIEW_FRAME_WIDTH_DESKTOP_PX = 552;

export type PreviewDevice = 'mobile' | 'tablet' | 'desktop';

export function getSeeMoreCharCutoff(device: PreviewDevice): number {
  switch (device) {
    case 'mobile':
      return LINKEDIN_SEE_MORE_CHARS_MOBILE;
    case 'tablet':
      return LINKEDIN_SEE_MORE_CHARS_TABLET;
    default:
      return LINKEDIN_SEE_MORE_CHARS_DESKTOP;
  }
}

export function getPreviewFrameWidthPx(device: PreviewDevice): number {
  switch (device) {
    case 'mobile':
      return PREVIEW_FRAME_WIDTH_MOBILE_PX;
    case 'tablet':
      return PREVIEW_FRAME_WIDTH_TABLET_PX;
    default:
      return PREVIEW_FRAME_WIDTH_DESKTOP_PX;
  }
}

/** Recommended image specs (design pixels). */
export const LINKEDIN_IMAGE_LANDSCAPE = { w: 1200, h: 627, label: 'Landscape', ratio: '1200 × 627 (1.91:1)' };
export const LINKEDIN_IMAGE_SQUARE = { w: 1080, h: 1080, label: 'Square', ratio: '1080 × 1080 (1:1)' };
export const LINKEDIN_IMAGE_PORTRAIT = { w: 1080, h: 1350, label: 'Portrait', ratio: '1080 × 1350 (4:5)' };
export const LINKEDIN_IMAGE_CAROUSEL_SLIDE = { w: 1080, h: 1080, label: 'Carousel Slide', ratio: '1080 × 1080 Per Slide' };

export const LINKEDIN_IMAGE_MAX_MB = 5;
export const LINKEDIN_IMAGE_FORMATS = 'JPG, PNG, GIF';

export type MediaPreviewMode = 'none' | 'landscape' | 'square' | 'portrait' | 'carousel';

export function getMediaAspectCss(mode: Exclude<MediaPreviewMode, 'none'>): string {
  switch (mode) {
    case 'landscape':
      return '1200 / 627';
    case 'square':
    case 'carousel':
      return '1 / 1';
    case 'portrait':
      return '1080 / 1350';
    default:
      return '1 / 1';
  }
}

export function getMediaSpecLabel(mode: Exclude<MediaPreviewMode, 'none'>): string {
  switch (mode) {
    case 'landscape':
      return `${LINKEDIN_IMAGE_LANDSCAPE.w} × ${LINKEDIN_IMAGE_LANDSCAPE.h} px · ${LINKEDIN_IMAGE_LANDSCAPE.ratio}`;
    case 'square':
      return `${LINKEDIN_IMAGE_SQUARE.w} × ${LINKEDIN_IMAGE_SQUARE.h} px · ${LINKEDIN_IMAGE_SQUARE.ratio}`;
    case 'portrait':
      return `${LINKEDIN_IMAGE_PORTRAIT.w} × ${LINKEDIN_IMAGE_PORTRAIT.h} px · ${LINKEDIN_IMAGE_PORTRAIT.ratio}`;
    case 'carousel':
      return `${LINKEDIN_IMAGE_CAROUSEL_SLIDE.ratio} · Max ${LINKEDIN_IMAGE_MAX_MB} MB · ${LINKEDIN_IMAGE_FORMATS}`;
  }
}
