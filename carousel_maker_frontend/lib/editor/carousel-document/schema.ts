import type { CanvasFormatId } from '@/lib/editor/canvas-format';
import type { SlideContent, SlideTypeKey } from '@/lib/editor/types';
import type { SlideBackgroundState } from '@/lib/patterns/types';
import type { CounterStyle, CornerElementStyle } from '@/lib/editor/slide-chrome';
import type { SlideHandleIntroState } from '@/lib/editor/slide-handle-intro';
import type { FontSizePreset, TextAlignment } from '@/lib/editor/slide-typography';
import type { FontMode } from '@/store/slide-font-store';
import type {
  IntroSlideLayout,
  IntroVariantLayoutCache,
  SwipePlacement,
} from '@/lib/editor/carousel-document/intro-layout';
import type {
  MiddleSlideLayout,
  MiddleVariantLayoutCache,
} from '@/lib/editor/carousel-document/middle-layout';
import type { SlideCategory } from '@/lib/editor/types';

export const SCHEMA_VERSION = 1 as const;

export type CarouselSchemaVersion = typeof SCHEMA_VERSION;

export interface CarouselAsset {
  id: string;
  kind: 'image';
  /** data URL for local draft; later workspace CDN URL */
  dataUrl: string;
  createdAt: string;
}

export interface CarouselThemePalette {
  paletteId: string | null;
  paletteSlug: string | null;
  isCustom: boolean;
  background: string;
  textColor: string;
  accentColor: string;
}

export interface CarouselThemeFonts {
  mode: FontMode;
  comboId: string | null;
  comboSlug: string | null;
  headingFontFamily: string;
  headingFontWeight: string;
  bodyFontFamily: string;
  bodyFontWeight: string;
}

export interface CarouselThemeTypography {
  sizePreset: FontSizePreset;
  scalePercent: number;
  textAlign: TextAlignment;
  uppercaseTitles: boolean;
}

export interface CarouselThemeConfig {
  palette: CarouselThemePalette;
  fonts: CarouselThemeFonts;
  typography: CarouselThemeTypography;
  backgroundEffect: SlideBackgroundState;
}

export interface CarouselChromeConfig {
  counter: CounterStyle;
  corner: CornerElementStyle;
}

export interface CarouselBrandingConfig extends SlideHandleIntroState {
  headshotAssetId: string | null;
  logoAssetId: string | null;
}

export interface CarouselSwipeDefaults {
  placement: SwipePlacement;
}

export interface CarouselDocumentMeta {
  title: string;
  canvasFormatId: CanvasFormatId;
  updatedAt: string;
}

export interface DocumentSlide {
  id: string;
  category: SlideCategory;
  type: SlideTypeKey;
  order: number;
  content: SlideContent;
  /** Intro / middle layouts + optional per-slide background when applied document-wide */
  layout?:
    | IntroSlideLayout
    | MiddleSlideLayout
    | { backgroundImage?: import('@/lib/editor/carousel-document/intro-layout').BackgroundImageConfig };
  /** Per-variant intro layout snapshots (basic / headshot / image). */
  introVariantCache?: IntroVariantLayoutCache;
  /** Per-variant middle layout snapshots (text / text_image / image). */
  middleVariantCache?: MiddleVariantLayoutCache;
}

export interface CarouselDocument {
  schemaVersion: CarouselSchemaVersion;
  id: string;
  meta: CarouselDocumentMeta;
  theme: CarouselThemeConfig;
  chrome: CarouselChromeConfig;
  branding: CarouselBrandingConfig;
  swipe: CarouselSwipeDefaults;
  assets: Record<string, CarouselAsset>;
  slides: DocumentSlide[];
}
