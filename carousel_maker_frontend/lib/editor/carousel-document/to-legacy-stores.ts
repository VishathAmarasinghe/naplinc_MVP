import type { CarouselDocument } from '@/lib/editor/carousel-document/schema';
import { saveHeadshotToStorage, saveLogoToStorage } from '@/lib/editor/handle-intro-storage';
import { useEditorStore } from '@/store/editor-store';
import { useSlideBackgroundStore } from '@/store/slide-background-store';
import { useSlideChromeStore } from '@/store/slide-chrome-store';
import { useSlideFontStore } from '@/store/slide-font-store';
import { useSlideHandleIntroStore } from '@/store/slide-handle-intro-store';
import { useSlideThemeStore } from '@/store/slide-theme-store';
import { useSlideTypographyStore } from '@/store/slide-typography-store';

/** Push CarouselDocument slices into existing Zustand stores (for sidebar + canvas). */
export function applyDocumentToLegacyStores(document: CarouselDocument): void {
  const { palette, fonts, typography, backgroundEffect } = document.theme;

  useSlideThemeStore.setState({
    paletteId: palette.paletteId,
    paletteSlug: palette.paletteSlug,
    isCustom: palette.isCustom,
    background: palette.background,
    textColor: palette.textColor,
    accentColor: palette.accentColor,
  });

  useSlideFontStore.setState({
    mode: fonts.mode,
    comboId: fonts.comboId,
    comboSlug: fonts.comboSlug,
    headingFontFamily: fonts.headingFontFamily,
    headingFontWeight: fonts.headingFontWeight,
    bodyFontFamily: fonts.bodyFontFamily,
    bodyFontWeight: fonts.bodyFontWeight,
  });

  useSlideTypographyStore.setState({
    sizePreset: typography.sizePreset,
    scalePercent: typography.scalePercent,
    textAlign: typography.textAlign,
    uppercaseTitles: typography.uppercaseTitles,
  });

  useSlideBackgroundStore.setState({
    effectType: backgroundEffect.effectType,
    patternId: backgroundEffect.patternId,
    textureId: backgroundEffect.textureId,
    gradientPresetId: backgroundEffect.gradientPresetId,
    gradientKind: backgroundEffect.gradientKind,
    linearGradient: { ...backgroundEffect.linearGradient },
    radialGradient: { ...backgroundEffect.radialGradient },
    opacity: backgroundEffect.opacity,
    foregroundColor: backgroundEffect.foregroundColor,
  });

  useSlideChromeStore.setState({
    counter: { ...document.chrome.counter },
    corner: { ...document.chrome.corner },
  });

  const headshotUrl = document.branding.headshotAssetId
    ? document.assets[document.branding.headshotAssetId]?.dataUrl ?? null
    : null;
  const logoUrl = document.branding.logoAssetId
    ? document.assets[document.branding.logoAssetId]?.dataUrl ?? null
    : null;

  saveHeadshotToStorage(headshotUrl);
  saveLogoToStorage(logoUrl);

  useSlideHandleIntroStore.setState({
    brandType: document.branding.brandType,
    personal: { ...document.branding.personal },
    business: { ...document.branding.business },
    headshotUrl,
    logoUrl,
    hydrated: true,
  });

  useEditorStore.setState({
    canvasFormatId: document.meta.canvasFormatId,
    slides: document.slides.map((s) => ({
      id: s.id,
      category: s.category,
      type: s.type,
      order: s.order,
      content: s.content,
      layout: s.layout,
    })),
  });
}
