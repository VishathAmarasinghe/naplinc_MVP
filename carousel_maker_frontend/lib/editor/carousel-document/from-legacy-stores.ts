import { createDefaultCarouselDocument } from '@/lib/editor/carousel-document/defaults';
import {
  createDefaultIntroLayout,
  bookendLayoutVariantFromType,
  getBookendLayout,
} from '@/lib/editor/carousel-document/intro-layout';
import { isBookendCategory } from '@/lib/editor/bookend-slide';
import { createDefaultMiddleLayout } from '@/lib/editor/carousel-document/middle-layout';
import { middleLayoutVariantFromType } from '@/lib/editor/middle-slide';
import type { CarouselAsset, CarouselDocument } from '@/lib/editor/carousel-document/schema';
import { loadHeadshotFromStorage, loadLogoFromStorage } from '@/lib/editor/handle-intro-storage';
import { useEditorStore } from '@/store/editor-store';
import { useSlideBackgroundStore } from '@/store/slide-background-store';
import { useSlideChromeStore } from '@/store/slide-chrome-store';
import { useSlideFontStore } from '@/store/slide-font-store';
import { useSlideHandleIntroStore } from '@/store/slide-handle-intro-store';
import { useSlideThemeStore } from '@/store/slide-theme-store';
import { useSlideTypographyStore } from '@/store/slide-typography-store';
import { useCarouselDocumentStore } from '@/store/carousel-document-store';

function assetFromDataUrl(dataUrl: string | null, prefix: string): CarouselAsset | null {
  if (!dataUrl) return null;
  return {
    id: `${prefix}-${Date.now()}`,
    kind: 'image',
    dataUrl,
    createdAt: new Date().toISOString(),
  };
}

/** Build CarouselDocument v1 from current Zustand editor + theme stores. */
export function buildDocumentFromLegacyStores(): CarouselDocument {
  const base = createDefaultCarouselDocument();
  const editor = useEditorStore.getState();
  const theme = useSlideThemeStore.getState();
  const fonts = useSlideFontStore.getState();
  const typography = useSlideTypographyStore.getState();
  const background = useSlideBackgroundStore.getState();
  const chrome = useSlideChromeStore.getState();
  const handle = useSlideHandleIntroStore.getState();

  const persistedAssets = useCarouselDocumentStore.getState().document.assets;
  const assets: Record<string, CarouselAsset> = {
    ...base.assets,
    ...persistedAssets,
  };

  const headshotAsset = assetFromDataUrl(loadHeadshotFromStorage(), 'headshot');
  const logoAsset = assetFromDataUrl(loadLogoFromStorage(), 'logo');

  let headshotAssetId: string | null = null;
  let logoAssetId: string | null = null;

  if (headshotAsset) {
    assets[headshotAsset.id] = headshotAsset;
    headshotAssetId = headshotAsset.id;
  }
  if (logoAsset) {
    assets[logoAsset.id] = logoAsset;
    logoAssetId = logoAsset.id;
  }

  const slides = editor.slides.map((slide) => {
    const docSlide = {
      id: slide.id,
      category: slide.category,
      type: slide.type,
      order: slide.order,
      content: { ...slide.content },
      layout: slide.layout,
      introVariantCache: slide.introVariantCache,
      middleVariantCache: slide.middleVariantCache,
    };

    if (isBookendCategory(slide.category) && !slide.layout) {
      const variant = bookendLayoutVariantFromType(slide.type);
      const layout = createDefaultIntroLayout(variant);
      if (
        slide.category === 'intro' &&
        headshotAssetId &&
        variant === 'headshot' &&
        layout.variant === 'headshot'
      ) {
        layout.headshot.assetId = headshotAssetId;
      }
      docSlide.layout = layout;
    }

    if (slide.category === 'middle' && !slide.layout) {
      const variant = middleLayoutVariantFromType(slide.type);
      docSlide.layout = createDefaultMiddleLayout(variant);
    }

    return docSlide;
  });

  return {
    ...base,
    id: base.id,
    meta: {
      ...base.meta,
      canvasFormatId: editor.canvasFormatId,
      updatedAt: new Date().toISOString(),
    },
    theme: {
      palette: {
        paletteId: theme.paletteId,
        paletteSlug: theme.paletteSlug,
        isCustom: theme.isCustom,
        background: theme.background,
        textColor: theme.textColor,
        accentColor: theme.accentColor,
      },
      fonts: {
        mode: fonts.mode,
        comboId: fonts.comboId,
        comboSlug: fonts.comboSlug,
        headingFontFamily: fonts.headingFontFamily,
        headingFontWeight: fonts.headingFontWeight,
        bodyFontFamily: fonts.bodyFontFamily,
        bodyFontWeight: fonts.bodyFontWeight,
      },
      typography: {
        sizePreset: typography.sizePreset,
        scalePercent: typography.scalePercent,
        textAlign: typography.textAlign,
        uppercaseTitles: typography.uppercaseTitles,
      },
      backgroundEffect: {
        effectType: background.effectType,
        patternId: background.patternId,
        textureId: background.textureId,
        gradientPresetId: background.gradientPresetId,
        gradientKind: background.gradientKind,
        linearGradient: { ...background.linearGradient },
        radialGradient: { ...background.radialGradient },
        opacity: background.opacity,
        foregroundColor: background.foregroundColor,
      },
    },
    chrome: {
      counter: { ...chrome.counter },
      corner: { ...chrome.corner },
    },
    branding: {
      brandType: handle.brandType,
      personal: { ...handle.personal },
      business: { ...handle.business },
      headshotAssetId,
      logoAssetId,
    },
    assets,
    slides,
  };
}

export function mergeIntroLayoutFromDocument(
  document: CarouselDocument,
  slideId: string
): ReturnType<typeof getBookendLayout> {
  const slide = document.slides.find((s) => s.id === slideId);
  if (!slide) return createDefaultIntroLayout('standard');
  return getBookendLayout(slide);
}
