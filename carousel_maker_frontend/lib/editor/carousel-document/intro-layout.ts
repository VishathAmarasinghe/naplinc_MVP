import type { SlideTypeKey } from '@/lib/editor/types';

/** Swipe / action button placement (intro + defaults). */
export type SwipePlacement =
  | 'bottom_right'
  | 'bottom_left'
  | 'after_content'
  | 'before_content'
  | 'in_flow';

export type SwipeAlign = 'inherit_text' | 'left' | 'center' | 'right';

export type IntroLayoutVariant = 'standard' | 'headshot' | 'image';

export type HeadshotPosition = 'above_content' | 'below_content';

export type HeadshotShape = 'circle' | 'square';

export type ImageSide = 'left' | 'center' | 'right';

export type BackgroundImageScope = 'slide' | 'document';

export interface BackgroundImageConfig {
  assetId: string | null;
  opacity: number;
  scope: BackgroundImageScope;
}

export interface ImageTransform {
  x: number;
  y: number;
  scale: number;
}

export const DEFAULT_IMAGE_TRANSFORM: ImageTransform = {
  x: 0,
  y: 0,
  scale: 1,
};

/** Headshot diameter in px at 1080px slide width when sizePercent is 100. */
export const INTRO_HEADSHOT_SIZE_BASE = 180;

export const INTRO_HEADSHOT_SIZE_MIN = 110;

export interface HeadshotLayoutConfig {
  assetId: string | null;
  position: HeadshotPosition;
  align: 'inherit_text';
  sizePercent: number;
  borderWidth: number;
  borderColor: string;
  borderRadius: number;
  shape: HeadshotShape;
}

export const DEFAULT_HEADSHOT_LAYOUT: HeadshotLayoutConfig = {
  assetId: null,
  position: 'above_content',
  align: 'inherit_text',
  sizePercent: 120,
  borderWidth: 2,
  borderColor: '#ffffff',
  borderRadius: 9999,
  shape: 'circle',
};

export type HeroImageVertical = 'top' | 'bottom';

export interface HeroImageLayoutConfig {
  assetId: string | null;
  /** Vertical band: top or bottom of slide. */
  vertical?: HeroImageVertical;
  side: ImageSide;
  transform: ImageTransform;
}

export const DEFAULT_HERO_IMAGE_LAYOUT: HeroImageLayoutConfig = {
  assetId: null,
  vertical: 'bottom',
  side: 'right',
  transform: { ...DEFAULT_IMAGE_TRANSFORM },
};

export interface IntroStandardLayout {
  variant: 'standard';
  swipePlacement?: SwipePlacement;
  backgroundImage?: BackgroundImageConfig;
}

export interface IntroHeadshotLayout {
  variant: 'headshot';
  headshot: HeadshotLayoutConfig;
  swipePlacement?: SwipePlacement;
  backgroundImage?: BackgroundImageConfig;
}

export interface IntroImageLayout {
  variant: 'image';
  heroImage: HeroImageLayoutConfig;
  swipePlacement?: SwipePlacement;
  backgroundImage?: BackgroundImageConfig;
}

export type IntroSlideLayout =
  | IntroStandardLayout
  | IntroHeadshotLayout
  | IntroImageLayout;

export const DEFAULT_BACKGROUND_IMAGE: BackgroundImageConfig = {
  assetId: null,
  opacity: 0.4,
  scope: 'slide',
};

export const DEFAULT_SWIPE_PLACEMENT: SwipePlacement = 'bottom_right';

export function bookendLayoutVariantFromType(type: string): IntroLayoutVariant {
  if (type.includes('headshot')) return 'headshot';
  if (type.includes('image')) return 'image';
  return 'standard';
}

/** @deprecated Use bookendLayoutVariantFromType */
export function introLayoutVariantFromType(
  type: 'intro_standard' | 'intro_headshot' | 'intro_image'
): IntroLayoutVariant {
  return bookendLayoutVariantFromType(type);
}

export function bookendTypeFromVariant(
  category: 'intro' | 'outro',
  variant: IntroLayoutVariant
): SlideTypeKey {
  const prefix = category === 'outro' ? 'outro' : 'intro';
  switch (variant) {
    case 'headshot':
      return `${prefix}_headshot`;
    case 'image':
      return `${prefix}_image`;
    default:
      return `${prefix}_standard`;
  }
}

export function introTypeFromVariant(
  variant: IntroLayoutVariant
): 'intro_standard' | 'intro_headshot' | 'intro_image' {
  return bookendTypeFromVariant('intro', variant) as
    | 'intro_standard'
    | 'intro_headshot'
    | 'intro_image';
}

export function createDefaultIntroLayout(
  variant: IntroLayoutVariant
): IntroSlideLayout {
  const base = {
    swipePlacement: DEFAULT_SWIPE_PLACEMENT,
    backgroundImage: { ...DEFAULT_BACKGROUND_IMAGE },
  };

  switch (variant) {
    case 'headshot':
      return {
        variant: 'headshot',
        headshot: { ...DEFAULT_HEADSHOT_LAYOUT },
        ...base,
      };
    case 'image':
      return {
        variant: 'image',
        heroImage: { ...DEFAULT_HERO_IMAGE_LAYOUT },
        ...base,
      };
    default:
      return {
        variant: 'standard',
        ...base,
      };
  }
}

export function isIntroSlideLayout(layout: unknown): layout is IntroSlideLayout {
  if (!layout || typeof layout !== 'object') return false;
  const v = (layout as IntroSlideLayout).variant;
  return v === 'standard' || v === 'headshot' || v === 'image';
}

export function getBookendLayout(slide: {
  type: string;
  layout?: unknown;
}): IntroSlideLayout {
  if (isIntroSlideLayout(slide.layout)) return slide.layout;
  const variant = bookendLayoutVariantFromType(slide.type);
  return createDefaultIntroLayout(variant);
}

/** @deprecated Use getBookendLayout */
export function getIntroLayout(slide: {
  type: string;
  layout?: unknown;
}): IntroSlideLayout {
  return getBookendLayout(slide);
}

/** Saved layout snapshots per intro variant (basic / headshot / image). */
export type IntroVariantLayoutCache = Partial<
  Record<IntroLayoutVariant, IntroSlideLayout>
>;

export function cloneIntroLayout(layout: IntroSlideLayout): IntroSlideLayout {
  return JSON.parse(JSON.stringify(layout)) as IntroSlideLayout;
}

/** Swipe + background follow the user across variant switches. */
export function carrySharedIntroLayoutFields(
  target: IntroSlideLayout,
  source: IntroSlideLayout
): IntroSlideLayout {
  return {
    ...target,
    swipePlacement: source.swipePlacement ?? target.swipePlacement,
    backgroundImage: source.backgroundImage
      ? { ...source.backgroundImage }
      : target.backgroundImage,
  };
}

export function switchIntroLayoutVariant(
  slide: {
    type: string;
    category?: string;
    layout?: unknown;
    introVariantCache?: IntroVariantLayoutCache;
  },
  targetVariant: IntroLayoutVariant
): {
  type: SlideTypeKey;
  layout: IntroSlideLayout;
  introVariantCache: IntroVariantLayoutCache;
} {
  const category =
    slide.category === 'outro' || slide.type.startsWith('outro_') ? 'outro' : 'intro';
  const current = getBookendLayout(slide);
  const cache: IntroVariantLayoutCache = { ...(slide.introVariantCache ?? {}) };

  cache[current.variant] = cloneIntroLayout(current);

  const cached = cache[targetVariant];
  const layout = carrySharedIntroLayoutFields(
    cached ? cloneIntroLayout(cached) : createDefaultIntroLayout(targetVariant),
    current
  );

  cache[targetVariant] = cloneIntroLayout(layout);

  return {
    type: bookendTypeFromVariant(category, targetVariant),
    layout,
    introVariantCache: cache,
  };
}

export function syncIntroVariantCacheEntry(
  slide: {
    layout?: unknown;
    introVariantCache?: IntroVariantLayoutCache;
  },
  layout: IntroSlideLayout
): IntroVariantLayoutCache {
  const cache: IntroVariantLayoutCache = { ...(slide.introVariantCache ?? {}) };
  cache[layout.variant] = cloneIntroLayout(layout);
  return cache;
}
