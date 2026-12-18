import type { CSSProperties } from 'react';
import { fontFamilyStyle } from '@/lib/fonts/google-fonts';
import type { SlideCategory } from '@/lib/editor/types';

export type TextAlignment = 'left' | 'center' | 'right';
export type FontSizePreset = 'small' | 'large';

/** Base sizes in points before slider multiplier. */
export const FONT_SIZE_PRESETS: Record<
  FontSizePreset,
  {
    /** Intro + outro slide titles */
    bookendTitlePt: number;
    /** Middle slide titles (smaller than bookend) */
    middleTitlePt: number;
    /** Paragraph copy on all slide types */
    bodyPt: number;
  }
> = {
  small: { bookendTitlePt: 80, middleTitlePt: 68, bodyPt: 36 },
  large: { bookendTitlePt: 90, middleTitlePt: 76, bodyPt: 48 },
};

/** Tagline is slightly smaller than body copy (same font family/weight). */
export const TAGLINE_TO_BODY_RATIO = 12 / 14;

/** Shared tagline field classes (canvas + inspector). */
export const TAGLINE_FIELD_CLASS = 'tracking-wide opacity-80 leading-relaxed';

export const FONT_SCALE_SLIDER_MIN = 75;
export const FONT_SCALE_SLIDER_MAX = 125;
export const FONT_SCALE_SLIDER_DEFAULT = 100;

export interface ScaledFontSizes {
  bookendTitlePt: number;
  middleTitlePt: number;
  bodyPt: number;
  taglinePt: number;
}

export function getScaledFontSizes(
  preset: FontSizePreset,
  scalePercent: number
): ScaledFontSizes {
  const base = FONT_SIZE_PRESETS[preset];
  const mult = scalePercent / 100;
  const bodyPt = base.bodyPt * mult;
  return {
    bookendTitlePt: base.bookendTitlePt * mult,
    middleTitlePt: base.middleTitlePt * mult,
    bodyPt,
    taglinePt: bodyPt * TAGLINE_TO_BODY_RATIO,
  };
}

/** Title size for intro, outro, or middle slides. */
export function getSlideTitlePt(
  sizes: ScaledFontSizes,
  category: SlideCategory
): number {
  return category === 'middle' ? sizes.middleTitlePt : sizes.bookendTitlePt;
}

/** Points → design-space px at 1080px-wide canvas. */
export function ptToDesignPx(pt: number): number {
  return pt * (96 / 72);
}

/** Design px → rendered px on a thumbnail of given width. */
export function designPxToThumbnail(designPx: number, thumbWidth: number): number {
  return designPx * (thumbWidth / 1080);
}

export function ptToThumbnailPx(pt: number, thumbWidth: number): number {
  return designPxToThumbnail(ptToDesignPx(pt), thumbWidth);
}

/** Body font + tagline size for rich-text tagline fields. */
export function getTaglineFieldTypography(args: {
  taglinePt: number;
  bodyFontFamily: string;
  bodyFontWeight: string;
  renderWidth: number;
}): { className: string; style: CSSProperties } {
  return {
    className: TAGLINE_FIELD_CLASS,
    style: {
      fontSize: ptToThumbnailPx(args.taglinePt, args.renderWidth),
      fontFamily: fontFamilyStyle(args.bodyFontFamily),
      fontWeight: args.bodyFontWeight,
    },
  };
}

/** Inspector panel width used to scale tagline preview text. */
export const TAGLINE_INSPECTOR_RENDER_WIDTH = 280;

/** Flex + text utility classes for slide content columns. */
export function getSlideTextAlignClasses(align: TextAlignment): string {
  switch (align) {
    case 'center':
      return 'items-center text-center';
    case 'right':
      return 'items-end text-right';
    default:
      return 'items-start text-left';
  }
}
