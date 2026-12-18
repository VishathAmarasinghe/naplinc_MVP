'use client';

import { buildDocumentFromLegacyStores } from '@/lib/editor/carousel-document/from-legacy-stores';
import {
  bookendLayoutVariantFromType,
  createDefaultIntroLayout,
} from '@/lib/editor/carousel-document/intro-layout';
import { createDefaultMiddleLayout } from '@/lib/editor/carousel-document/middle-layout';
import { isBookendCategory } from '@/lib/editor/bookend-slide';
import { middleLayoutVariantFromType } from '@/lib/editor/middle-slide';
import {
  loadDocumentFromLocalStorage,
  schedulePersistDocument,
} from '@/lib/editor/carousel-document/persist';
import type { CarouselDocument } from '@/lib/editor/carousel-document/schema';
import { useEditorStore } from '@/store/editor-store';
import { applyDocumentToLegacyStores } from '@/lib/editor/carousel-document/to-legacy-stores';
import { useCarouselDocumentStore } from '@/store/carousel-document-store';

function syncSlidesToEditorStore(
  slides: CarouselDocument['slides']
): void {
  useEditorStore.getState().setSlides(
    slides.map((s) => ({
      id: s.id,
      category: s.category,
      type: s.type,
      order: s.order,
      content: s.content,
      layout: s.layout,
      introVariantCache: s.introVariantCache,
      middleVariantCache: s.middleVariantCache,
    }))
  );
}
import { useSlideBackgroundStore } from '@/store/slide-background-store';
import { useSlideChromeStore } from '@/store/slide-chrome-store';
import { useSlideFontStore } from '@/store/slide-font-store';
import { useSlideHandleIntroStore } from '@/store/slide-handle-intro-store';
import { useSlideThemeStore } from '@/store/slide-theme-store';
import { useSlideTypographyStore } from '@/store/slide-typography-store';

let bridgeInitialized = false;
let syncingFromLegacy = false;

/** Hydrate document store from localStorage or legacy stores; wire dual-write. */
export function initializeCarouselDocumentBridge(): void {
  if (bridgeInitialized || typeof window === 'undefined') return;
  bridgeInitialized = true;

  const stored = loadDocumentFromLocalStorage();
  const document = normalizeSlideLayouts(stored ?? buildDocumentFromLegacyStores());

  applyDocumentToLegacyStores(document);
  useCarouselDocumentStore.getState().loadDocument(document);

  const syncLegacyToDocument = () => {
    if (syncingFromLegacy) return;
    syncingFromLegacy = true;
    try {
      const next = buildDocumentFromLegacyStores();
      const current = useCarouselDocumentStore.getState().document;
      const document: CarouselDocument = {
        ...next,
        id: current.id,
        meta: { ...next.meta, updatedAt: new Date().toISOString() },
        assets: { ...next.assets, ...current.assets },
        slides: mergeSlidesLayout(current.slides, next.slides),
      };
      useCarouselDocumentStore.setState({ document });
      useCarouselDocumentStore.getState().reconcileIntroSwipeWithHandleIntro();
      const reconciled = useCarouselDocumentStore.getState().document;
      syncSlidesToEditorStore(reconciled.slides);
      schedulePersistDocument(reconciled);
    } finally {
      syncingFromLegacy = false;
    }
  };

  useSlideThemeStore.subscribe(syncLegacyToDocument);
  useSlideFontStore.subscribe(syncLegacyToDocument);
  useSlideTypographyStore.subscribe(syncLegacyToDocument);
  useSlideBackgroundStore.subscribe(syncLegacyToDocument);
  useSlideChromeStore.subscribe(syncLegacyToDocument);
  useSlideHandleIntroStore.subscribe(syncLegacyToDocument);
}

export function runWithLegacySync<T>(fn: () => T): T {
  syncingFromLegacy = true;
  try {
    return fn();
  } finally {
    syncingFromLegacy = false;
  }
}

function normalizeSlideLayouts(document: CarouselDocument): CarouselDocument {
  let changed = false;
  const slides = document.slides.map((slide) => {
    if (slide.layout) return slide;
    if (isBookendCategory(slide.category)) {
      changed = true;
      const variant = bookendLayoutVariantFromType(slide.type);
      return { ...slide, layout: createDefaultIntroLayout(variant) };
    }
    if (slide.category === 'middle') {
      changed = true;
      const variant = middleLayoutVariantFromType(slide.type);
      return { ...slide, layout: createDefaultMiddleLayout(variant) };
    }
    return slide;
  });
  return changed ? { ...document, slides } : document;
}

function mergeSlidesLayout(
  current: ReturnType<typeof useCarouselDocumentStore.getState>['document']['slides'],
  next: ReturnType<typeof useCarouselDocumentStore.getState>['document']['slides']
) {
  return next.map((slide) => {
    const prev = current.find((s) => s.id === slide.id);
    if (prev && (slide.category === 'intro' || slide.category === 'outro')) {
      return {
        ...slide,
        layout: prev.layout ?? slide.layout,
        content: prev.content,
        introVariantCache: prev.introVariantCache,
      };
    }
    if (prev && slide.category === 'middle') {
      return {
        ...slide,
        layout: prev.layout ?? slide.layout,
        content: prev.content,
        middleVariantCache: prev.middleVariantCache,
      };
    }
    return slide;
  });
}
