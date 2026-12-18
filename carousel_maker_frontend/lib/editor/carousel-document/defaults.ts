import { DEFAULT_CANVAS_FORMAT_ID } from '@/lib/editor/canvas-format';
import { MOCK_SLIDES } from '@/lib/editor/mock-document';
import {
  createDefaultIntroLayout,
  bookendLayoutVariantFromType,
  DEFAULT_SWIPE_PLACEMENT,
} from '@/lib/editor/carousel-document/intro-layout';
import { isBookendCategory } from '@/lib/editor/bookend-slide';
import { createDefaultMiddleLayout } from '@/lib/editor/carousel-document/middle-layout';
import { middleLayoutVariantFromType } from '@/lib/editor/middle-slide';
import type { CarouselDocument, DocumentSlide } from '@/lib/editor/carousel-document/schema';
import { SCHEMA_VERSION } from '@/lib/editor/carousel-document/schema';
import { DEFAULT_COUNTER_STYLE, DEFAULT_CORNER_STYLE } from '@/lib/editor/slide-chrome';
import { DEFAULT_HANDLE_INTRO_STATE } from '@/lib/editor/slide-handle-intro';
import { DEFAULT_SLIDE_THEME } from '@/lib/theme/slide-colors';
import { DEFAULT_SLIDE_FONTS } from '@/store/slide-font-store';
import {
  DEFAULT_LINEAR_GRADIENT,
  DEFAULT_RADIAL_GRADIENT,
} from '@/lib/gradients/adjustable-gradient';
import { DEFAULT_PATTERN_OPACITY } from '@/lib/patterns/catalog';
import { FONT_SCALE_SLIDER_DEFAULT } from '@/lib/editor/slide-typography';

function createDocumentId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `carousel-${Date.now()}`;
}

function slidesFromMock(): DocumentSlide[] {
  return MOCK_SLIDES.map((slide) => {
    const docSlide: DocumentSlide = {
      id: slide.id,
      category: slide.category,
      type: slide.type,
      order: slide.order,
      content: { ...slide.content },
    };

    if (isBookendCategory(slide.category)) {
      const variant = bookendLayoutVariantFromType(slide.type);
      docSlide.layout = createDefaultIntroLayout(variant);
    }

    if (slide.category === 'middle') {
      const variant = middleLayoutVariantFromType(slide.type);
      docSlide.layout = createDefaultMiddleLayout(variant);
    }

    return docSlide;
  });
}

export function createDefaultCarouselDocument(): CarouselDocument {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: createDocumentId(),
    meta: {
      title: 'Untitled carousel',
      canvasFormatId: DEFAULT_CANVAS_FORMAT_ID,
      updatedAt: new Date().toISOString(),
    },
    theme: {
      palette: { ...DEFAULT_SLIDE_THEME },
      fonts: { ...DEFAULT_SLIDE_FONTS },
      typography: {
        sizePreset: 'small',
        scalePercent: FONT_SCALE_SLIDER_DEFAULT,
        textAlign: 'left',
        uppercaseTitles: false,
      },
      backgroundEffect: {
        effectType: null,
        patternId: null,
        textureId: null,
        gradientPresetId: null,
        gradientKind: null,
        linearGradient: { ...DEFAULT_LINEAR_GRADIENT },
        radialGradient: { ...DEFAULT_RADIAL_GRADIENT },
        opacity: DEFAULT_PATTERN_OPACITY,
        foregroundColor: null,
      },
    },
    chrome: {
      counter: { ...DEFAULT_COUNTER_STYLE },
      corner: { ...DEFAULT_CORNER_STYLE },
    },
    branding: {
      ...DEFAULT_HANDLE_INTRO_STATE,
      headshotAssetId: null,
      logoAssetId: null,
    },
    swipe: {
      placement: DEFAULT_SWIPE_PLACEMENT,
    },
    assets: {},
    slides: slidesFromMock(),
  };
}
