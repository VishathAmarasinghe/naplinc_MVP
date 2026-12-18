import type { SlideTypeKey } from '@/lib/editor/types';
import {
  DEFAULT_IMAGE_TRANSFORM,
  type ImageTransform,
} from '@/lib/editor/carousel-document/intro-layout';
import type { MiddleLayoutVariant } from '@/lib/editor/middle-slide';
import { middleLayoutVariantFromType, middleTypeFromVariant } from '@/lib/editor/middle-slide';

export type MiddleImageOrientation = 'horizontal' | 'vertical';

/** Image band at top or bottom when orientation is horizontal. */
export type MiddleHorizontalPlacement = 'top' | 'bottom';

/** Image band at left or right when orientation is vertical. */
export type MiddleVerticalPlacement = 'left' | 'right';

export type MiddleImagePlacement = MiddleHorizontalPlacement | MiddleVerticalPlacement;

export type MiddleImageFitMode = 'fit' | 'fill';

/** Shared image controls for split-section and full-slide middle layouts. */
export interface MiddleSlideImageConfig {
  assetId: string | null;
  transform: ImageTransform;
  fitMode: MiddleImageFitMode;
  /** Inset from slide edges when on (full slide or image band). */
  borderGap: boolean;
}

export const DEFAULT_MIDDLE_SLIDE_IMAGE: MiddleSlideImageConfig = {
  assetId: null,
  transform: { ...DEFAULT_IMAGE_TRANSFORM },
  fitMode: 'fit',
  borderGap: true,
};

export interface MiddleSectionImageConfig extends MiddleSlideImageConfig {
  orientation: MiddleImageOrientation;
  /** Top/bottom when horizontal; left/right when vertical. */
  placement: MiddleImagePlacement;
}

export const DEFAULT_MIDDLE_SECTION_IMAGE: MiddleSectionImageConfig = {
  ...DEFAULT_MIDDLE_SLIDE_IMAGE,
  orientation: 'horizontal',
  placement: 'bottom',
};

export interface MiddleImageOnlyLayout {
  variant: 'image';
  fullImage: MiddleSlideImageConfig;
}

export interface MiddleTextLayout {
  variant: 'text';
}

export interface MiddleTextImageLayout {
  variant: 'text_image';
  sectionImage: MiddleSectionImageConfig;
}

export type MiddleSlideLayout =
  | MiddleTextLayout
  | MiddleTextImageLayout
  | MiddleImageOnlyLayout;

export function isMiddleSlideLayout(layout: unknown): layout is MiddleSlideLayout {
  if (!layout || typeof layout !== 'object') return false;
  const v = (layout as MiddleSlideLayout).variant;
  return v === 'text' || v === 'text_image' || v === 'image';
}

export function getMiddleSlideImageFromLayout(
  layout: MiddleSlideLayout
): MiddleSlideImageConfig | null {
  if (layout.variant === 'text_image') return layout.sectionImage;
  if (layout.variant === 'image') return layout.fullImage;
  return null;
}

/** Image fields shared between text+image and image-only middle layouts. */
export type MiddleSharedImageFields = Pick<
  MiddleSlideImageConfig,
  'assetId' | 'transform' | 'fitMode'
>;

export function pickMiddleSharedImageFields(
  config: MiddleSlideImageConfig
): MiddleSharedImageFields {
  return {
    assetId: config.assetId,
    transform: { ...config.transform },
    fitMode: config.fitMode,
  };
}

export function applyMiddleSharedImageFields(
  layout: MiddleSlideLayout,
  shared: MiddleSharedImageFields
): MiddleSlideLayout {
  return patchMiddleSlideImage(layout, {
    assetId: shared.assetId,
    transform: { ...shared.transform },
    fitMode: shared.fitMode,
  });
}

export function propagateMiddleSharedImageToCache(
  cache: MiddleVariantLayoutCache,
  activeVariant: MiddleLayoutVariant,
  shared: MiddleSharedImageFields
): MiddleVariantLayoutCache {
  const next: MiddleVariantLayoutCache = { ...cache };
  const imageVariants: MiddleLayoutVariant[] = ['text_image', 'image'];
  for (const variant of imageVariants) {
    if (variant === activeVariant) continue;
    const entry = next[variant];
    if (!entry) continue;
    next[variant] = applyMiddleSharedImageFields(entry, shared);
  }
  return next;
}

export function syncMiddleVariantCacheWithSharedImage(
  slide: { middleVariantCache?: MiddleVariantLayoutCache },
  layout: MiddleSlideLayout
): MiddleVariantLayoutCache {
  let cache = syncMiddleVariantCacheEntry(slide, layout);
  const image = getMiddleSlideImageFromLayout(layout);
  if (image) {
    cache = propagateMiddleSharedImageToCache(
      cache,
      layout.variant,
      pickMiddleSharedImageFields(image)
    );
  }
  return cache;
}

export function clearMiddleSlideImagePatch(): Partial<MiddleSlideImageConfig> {
  return {
    assetId: null,
    transform: { ...DEFAULT_IMAGE_TRANSFORM },
  };
}

export function patchMiddleSlideImage(
  layout: MiddleSlideLayout,
  patch: Partial<MiddleSlideImageConfig>
): MiddleSlideLayout {
  if (layout.variant === 'text_image') {
    return {
      ...layout,
      sectionImage: { ...layout.sectionImage, ...patch },
    };
  }
  if (layout.variant === 'image') {
    return {
      ...layout,
      fullImage: { ...layout.fullImage, ...patch },
    };
  }
  return layout;
}

export function createDefaultMiddleLayout(
  variant: MiddleLayoutVariant
): MiddleSlideLayout {
  if (variant === 'text_image') {
    return {
      variant: 'text_image',
      sectionImage: { ...DEFAULT_MIDDLE_SECTION_IMAGE },
    };
  }
  if (variant === 'image') {
    return {
      variant: 'image',
      fullImage: { ...DEFAULT_MIDDLE_SLIDE_IMAGE },
    };
  }
  return { variant: 'text' };
}

export function getMiddleLayout(slide: {
  type: string;
  layout?: unknown;
}): MiddleSlideLayout {
  if (isMiddleSlideLayout(slide.layout)) {
    return slide.layout;
  }
  return createDefaultMiddleLayout(middleLayoutVariantFromType(slide.type));
}

export type MiddleVariantLayoutCache = Partial<
  Record<MiddleLayoutVariant, MiddleSlideLayout>
>;

export function cloneMiddleLayout(layout: MiddleSlideLayout): MiddleSlideLayout {
  return JSON.parse(JSON.stringify(layout)) as MiddleSlideLayout;
}

export function switchMiddleLayoutVariant(
  slide: {
    type: string;
    layout?: unknown;
    middleVariantCache?: MiddleVariantLayoutCache;
  },
  targetVariant: MiddleLayoutVariant
): {
  type: SlideTypeKey;
  layout: MiddleSlideLayout;
  middleVariantCache: MiddleVariantLayoutCache;
} {
  const current = getMiddleLayout(slide);
  const cache: MiddleVariantLayoutCache = { ...(slide.middleVariantCache ?? {}) };

  cache[current.variant] = cloneMiddleLayout(current);

  const cached = cache[targetVariant];
  let layout = cached
    ? cloneMiddleLayout(cached)
    : createDefaultMiddleLayout(targetVariant);

  const sourceImage = getMiddleSlideImageFromLayout(current);
  if (
    sourceImage &&
    (targetVariant === 'text_image' || targetVariant === 'image')
  ) {
    layout = applyMiddleSharedImageFields(
      layout,
      pickMiddleSharedImageFields(sourceImage)
    );
  }

  cache[targetVariant] = cloneMiddleLayout(layout);

  return {
    type: middleTypeFromVariant(targetVariant),
    layout,
    middleVariantCache: cache,
  };
}

export function syncMiddleVariantCacheEntry(
  slide: {
    layout?: unknown;
    middleVariantCache?: MiddleVariantLayoutCache;
  },
  layout: MiddleSlideLayout
): MiddleVariantLayoutCache {
  const cache: MiddleVariantLayoutCache = { ...(slide.middleVariantCache ?? {}) };
  cache[layout.variant] = cloneMiddleLayout(layout);
  return cache;
}

export function getMiddleImagePlacement(
  config: MiddleSectionImageConfig
): MiddleImagePlacement {
  if (config.orientation === 'vertical') {
    if (config.placement === 'top' || config.placement === 'bottom') {
      return 'left';
    }
    return config.placement === 'right' ? 'right' : 'left';
  }
  if (config.placement === 'left' || config.placement === 'right') {
    return 'bottom';
  }
  return config.placement === 'top' ? 'top' : 'bottom';
}

export function normalizeMiddleImagePlacement(
  config: MiddleSectionImageConfig
): MiddleSectionImageConfig {
  const placement = getMiddleImagePlacement(config);
  return { ...config, placement };
}
