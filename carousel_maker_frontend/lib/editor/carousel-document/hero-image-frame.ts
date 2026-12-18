import type { CSSProperties } from 'react';
import type {
  HeroImageLayoutConfig,
  HeroImageVertical,
  ImageSide,
} from '@/lib/editor/carousel-document/intro-layout';

export type { HeroImageVertical };

/** Corner (left/right) frame size — fraction of slide width × height. */
export const HERO_CORNER_WIDTH_RATIO = 0.6;
export const HERO_CORNER_HEIGHT_RATIO = 0.6;

/** Center band frame size — wide strip at top or bottom center. */
export const HERO_CENTER_WIDTH_RATIO = 0.9;
export const HERO_CENTER_HEIGHT_RATIO = 0.3;

export const HERO_FRAME_INSET_X_RATIO = 0.04;
export const HERO_FRAME_INSET_Y_RATIO = 0.04;

export interface HeroImageFrameMetrics {
  frameWidth: number;
  frameHeight: number;
  vertical: HeroImageVertical;
  side: ImageSide;
  isCenterBand: boolean;
  style: CSSProperties;
}

export function getHeroImageVertical(
  hero: HeroImageLayoutConfig
): HeroImageVertical {
  return hero.vertical ?? 'top';
}

export function computeHeroImageFrameMetrics(
  hero: HeroImageLayoutConfig,
  slideWidth: number,
  slideHeight: number
): HeroImageFrameMetrics {
  const vertical = getHeroImageVertical(hero);
  const { side } = hero;
  const isCenterBand = side === 'center';

  const frameWidth = slideWidth * (isCenterBand ? HERO_CENTER_WIDTH_RATIO : HERO_CORNER_WIDTH_RATIO);
  const frameHeight =
    slideHeight * (isCenterBand ? HERO_CENTER_HEIGHT_RATIO : HERO_CORNER_HEIGHT_RATIO);

  const insetX = slideWidth * HERO_FRAME_INSET_X_RATIO;
  const insetY = slideHeight * HERO_FRAME_INSET_Y_RATIO;

  const horizontal: CSSProperties =
    side === 'center'
      ? { left: '50%', transform: 'translateX(-50%)' }
      : side === 'right'
        ? { right: insetX }
        : { left: insetX };

  const verticalStyle: CSSProperties =
    vertical === 'bottom' ? { bottom: insetY } : { top: insetY };

  return {
    frameWidth,
    frameHeight,
    vertical,
    side,
    isCenterBand,
    style: {
      width: frameWidth,
      height: frameHeight,
      ...verticalStyle,
      ...horizontal,
    },
  };
}

export interface HeroImageContentInsets {
  paddingTop: number;
  paddingBottom: number;
  paddingLeft: number;
  paddingRight: number;
}

export function computeHeroImageContentInsets(
  metrics: HeroImageFrameMetrics,
  scale: number
): HeroImageContentInsets {
  const gap = Math.max(8, 12 * scale);
  const { frameWidth, frameHeight, vertical, side, isCenterBand } = metrics;

  let paddingTop = 0;
  let paddingBottom = 0;
  let paddingLeft = 0;
  let paddingRight = 0;

  if (vertical === 'top') {
    paddingTop = frameHeight + gap;
  } else {
    paddingBottom = frameHeight + gap;
  }

  if (!isCenterBand) {
    if (side === 'left') {
      paddingLeft = frameWidth + gap;
    } else if (side === 'right') {
      paddingRight = frameWidth + gap;
    }
  }

  return { paddingTop, paddingBottom, paddingLeft, paddingRight };
}
