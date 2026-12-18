import { getIntroLayout, type SwipePlacement } from '@/lib/editor/carousel-document/intro-layout';
import type { CarouselDocument, DocumentSlide } from '@/lib/editor/carousel-document/schema';
import {
  shouldShowHandleIntro,
  shouldShowHandlePersonalBrand,
} from '@/lib/editor/layout-engine/resolve-slide-layout';

/** Swipe on the left conflicts with handle intro on the bottom row (handle is left). */
export const BOTTOM_LEFT_SWIPE_WITH_HANDLE: SwipePlacement = 'bottom_left';

export const HANDLE_INTRO_SWIPE_FALLBACK: SwipePlacement = 'bottom_right';

/** True when handle branding uses the bottom row. */
export function doesHandleIntroOccupyBottomRow(
  document: CarouselDocument,
  slide: DocumentSlide
): boolean {
  if (!shouldShowHandleIntro(document, slide)) return false;

  const { branding } = document;
  if (branding.brandType === 'personal') {
    return (
      branding.personal.orientation === 'bottom' &&
      shouldShowHandlePersonalBrand(document, slide)
    );
  }

  const layout = getIntroLayout(slide);
  return layout.variant === 'image';
}

export function getDisabledSwipePlacementsForHandleIntro(
  document: CarouselDocument,
  slide: DocumentSlide
): SwipePlacement[] {
  if (!doesHandleIntroOccupyBottomRow(document, slide)) return [];
  return [BOTTOM_LEFT_SWIPE_WITH_HANDLE];
}

export function coerceSwipePlacementForHandleIntro(
  placement: SwipePlacement,
  document: CarouselDocument,
  slide: DocumentSlide
): SwipePlacement {
  if (
    placement === BOTTOM_LEFT_SWIPE_WITH_HANDLE &&
    doesHandleIntroOccupyBottomRow(document, slide)
  ) {
    return HANDLE_INTRO_SWIPE_FALLBACK;
  }
  return placement;
}
