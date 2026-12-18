import { isBookendCategory } from '@/lib/editor/bookend-slide';
import {
  getBookendLayout,
  type ImageSide,
  type SwipeAlign,
  type SwipePlacement,
} from '@/lib/editor/carousel-document/intro-layout';
import { resolveEffectiveSwipePlacement } from '@/lib/editor/carousel-document/intro-image-layout-engine';
import { coerceSwipePlacementForHandleIntro } from '@/lib/editor/handle-intro-swipe-placement';
import type { CarouselDocument } from '@/lib/editor/carousel-document/schema';
import type { DocumentSlide } from '@/lib/editor/carousel-document/schema';
import type { TextAlignment } from '@/lib/editor/slide-typography';

export interface EffectiveSlideLayout {
  textAlign: TextAlignment;
  swipePlacement: SwipePlacement;
  swipeAlign: SwipeAlign;
  showHandlePersonalAvatar: boolean;
  showHandleIntro: boolean;
  contentVerticalAlign: 'center';
}

export function mapImageSideToTextAlign(side: ImageSide): TextAlignment {
  switch (side) {
    case 'center':
      return 'center';
    case 'right':
      return 'left';
    case 'left':
      return 'right';
    default:
      return 'left';
  }
}

export function resolveSwipeAlign(
  placement: SwipePlacement,
  textAlign: TextAlignment
): SwipeAlign {
  if (
    placement === 'in_flow' ||
    placement === 'after_content' ||
    placement === 'before_content'
  ) {
    return 'inherit_text';
  }
  return textAlign;
}

export function shouldShowHandlePersonalAvatar(
  document: CarouselDocument,
  slide: DocumentSlide
): boolean {
  if (document.branding.brandType !== 'personal' || !document.branding.personal.enabled) {
    return false;
  }

  if (!isBookendCategory(slide.category)) return true;

  const layout = getBookendLayout(slide);
  // Headshot bookend slide already shows a profile image; hide only the handle avatar.
  if (layout.variant === 'headshot') {
    return false;
  }

  return true;
}

/** Personal handle row (name + handle, optional avatar). */
export function shouldShowHandlePersonalBrand(
  document: CarouselDocument,
  slide: DocumentSlide
): boolean {
  if (document.branding.brandType !== 'personal' || !document.branding.personal.enabled) {
    return false;
  }
  return shouldShowHandleIntro(document, slide);
}

export function shouldShowHandleIntro(
  document: CarouselDocument,
  slide: DocumentSlide
): boolean {
  const config =
    document.branding.brandType === 'personal'
      ? document.branding.personal
      : document.branding.business;

  if (!config.enabled) return false;
  if (config.introOutroOnly && slide.category === 'middle') return false;
  return true;
}

export function resolveSwipePlacement(
  document: CarouselDocument,
  slide: DocumentSlide
): SwipePlacement {
  if (isBookendCategory(slide.category)) {
    const layout = getBookendLayout(slide);
    return layout.swipePlacement ?? document.swipe.placement;
  }
  return document.swipe.placement;
}

export function resolveSlideLayout(
  document: CarouselDocument,
  slideId: string
): EffectiveSlideLayout {
  const slide = document.slides.find((s) => s.id === slideId);
  if (!slide) {
    return {
      textAlign: document.theme.typography.textAlign,
      swipePlacement: document.swipe.placement,
      swipeAlign: 'inherit_text',
      showHandlePersonalAvatar: false,
      showHandleIntro: false,
      contentVerticalAlign: 'center',
    };
  }

  let textAlign = document.theme.typography.textAlign;

  let swipePlacement = resolveSwipePlacement(document, slide);

  if (isBookendCategory(slide.category)) {
    const layout = getBookendLayout(slide);
    if (layout.variant === 'image') {
      swipePlacement = resolveEffectiveSwipePlacement(
        swipePlacement,
        layout.heroImage
      );
    }
    swipePlacement = coerceSwipePlacementForHandleIntro(
      swipePlacement,
      document,
      slide
    );
  }

  const swipeAlign = resolveSwipeAlign(swipePlacement, textAlign);

  return {
    textAlign,
    swipePlacement,
    swipeAlign,
    showHandlePersonalAvatar: shouldShowHandlePersonalAvatar(document, slide),
    showHandleIntro: shouldShowHandleIntro(document, slide),
    contentVerticalAlign: 'center',
  };
}

export function getAssetDataUrl(
  document: CarouselDocument,
  assetId: string | null | undefined
): string | null {
  if (!assetId) return null;
  return document.assets[assetId]?.dataUrl ?? null;
}
