'use client';

import { create } from 'zustand';
import {
  createDefaultCarouselDocument,
  getBookendLayout,
  isIntroSlideLayout,
  switchIntroLayoutVariant,
  syncIntroVariantCacheEntry,
  type IntroLayoutVariant,
  type IntroSlideLayout,
  type SwipePlacement,
} from '@/lib/editor/carousel-document';
import { isBookendCategory } from '@/lib/editor/bookend-slide';
import { repositionSwipeForHeroImage } from '@/lib/editor/carousel-document/intro-image-layout-engine';
import { coerceSwipePlacementForHandleIntro } from '@/lib/editor/handle-intro-swipe-placement';
import type {
  CarouselAsset,
  CarouselDocument,
  DocumentSlide,
} from '@/lib/editor/carousel-document/schema';
import {
  getDocumentJsonString,
  schedulePersistDocument,
} from '@/lib/editor/carousel-document/persist';
import {
  getMiddleLayout,
  switchMiddleLayoutVariant,
  syncMiddleVariantCacheWithSharedImage,
  type MiddleSlideLayout,
} from '@/lib/editor/carousel-document/middle-layout';
import {
  cloneMiddleDocumentSlide,
  createDefaultMiddleSlide,
  deleteMiddleSlide as removeMiddleSlideFromDocument,
  insertMiddleSlideAfter,
  moveMiddleSlideToMiddleIndex,
} from '@/lib/editor/middle-slide-operations';
import { type MiddleLayoutVariant } from '@/lib/editor/middle-slide';
import type { SlideContent, SlideTypeKey } from '@/lib/editor/types';
import { applyDocumentToLegacyStores } from '@/lib/editor/carousel-document/to-legacy-stores';
import { useEditorStore } from '@/store/editor-store';

function touchMeta(doc: CarouselDocument): CarouselDocument {
  return {
    ...doc,
    meta: { ...doc.meta, updatedAt: new Date().toISOString() },
  };
}

function syncSlidesToEditorStore(slides: DocumentSlide[]) {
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

function persist(doc: CarouselDocument) {
  schedulePersistDocument(doc);
}

function applyImageSwipeCollision(
  layout: IntroSlideLayout,
  document: CarouselDocument
): IntroSlideLayout {
  if (layout.variant !== 'image') return layout;
  const stored =
    layout.swipePlacement ?? document.swipe.placement;
  const resolved = repositionSwipeForHeroImage(stored, layout.heroImage);
  if (resolved === stored) return layout;
  return { ...layout, swipePlacement: resolved };
}

function applyHandleIntroSwipeCollision(
  layout: IntroSlideLayout,
  document: CarouselDocument,
  slide: DocumentSlide
): IntroSlideLayout {
  const stored = layout.swipePlacement ?? document.swipe.placement;
  const coerced = coerceSwipePlacementForHandleIntro(stored, document, slide);
  if (coerced === stored) return layout;
  return { ...layout, swipePlacement: coerced };
}

interface CarouselDocumentStore {
  document: CarouselDocument;
  hydrated: boolean;

  loadDocument: (document: CarouselDocument) => void;
  resetDocument: () => void;
  setHydrated: (value: boolean) => void;

  patchDocument: (patch: Partial<CarouselDocument>) => void;
  patchSlide: (slideId: string, patch: Partial<DocumentSlide>) => void;
  patchSlideContent: (slideId: string, patch: Partial<SlideContent>) => void;
  patchIntroLayout: (
    slideId: string,
    patch: Partial<IntroSlideLayout> | ((layout: IntroSlideLayout) => IntroSlideLayout)
  ) => void;
  patchMiddleLayout: (
    slideId: string,
    patch: Partial<MiddleSlideLayout> | ((layout: MiddleSlideLayout) => MiddleSlideLayout)
  ) => void;

  setIntroVariant: (slideId: string, variant: IntroLayoutVariant) => void;
  setMiddleVariant: (slideId: string, variant: MiddleLayoutVariant) => void;
  setSwipePlacement: (slideId: string, placement: SwipePlacement) => void;
  upsertAsset: (asset: CarouselAsset) => string;
  removeAsset: (assetId: string) => void;
  applyBackgroundToAllSlides: (sourceSlideId: string) => void;

  moveMiddleSlideToFront: (slideId: string) => void;
  moveMiddleSlideToBack: (slideId: string) => void;
  duplicateMiddleSlide: (slideId: string) => void;
  addMiddleSlideAfter: (slideId: string) => void;
  deleteMiddleSlide: (slideId: string) => void;

  getDocumentJson: (pretty?: boolean) => string;
  getIntroSlide: () => DocumentSlide | undefined;
  reconcileIntroSwipeWithHandleIntro: () => void;
}

export const useCarouselDocumentStore = create<CarouselDocumentStore>((set, get) => ({
  document: createDefaultCarouselDocument(),
  hydrated: false,

  loadDocument: (document) => {
    set({ document: touchMeta(document), hydrated: true });
    syncSlidesToEditorStore(document.slides);
    persist(document);
  },

  resetDocument: () => {
    const doc = createDefaultCarouselDocument();
    set({ document: doc, hydrated: true });
    syncSlidesToEditorStore(doc.slides);
    persist(doc);
  },

  setHydrated: (hydrated) => set({ hydrated }),

  patchDocument: (patch) => {
    set((state) => {
      const document = touchMeta({ ...state.document, ...patch });
      applyDocumentToLegacyStores(document);
      persist(document);
      return { document };
    });
  },

  patchSlide: (slideId, patch) => {
    set((state) => {
      const slides = state.document.slides.map((slide) =>
        slide.id === slideId ? { ...slide, ...patch } : slide
      );
      const document = touchMeta({ ...state.document, slides });
      syncSlidesToEditorStore(slides);
      persist(document);
      return { document };
    });
  },

  patchSlideContent: (slideId, patch) => {
    set((state) => {
      const slides = state.document.slides.map((slide) =>
        slide.id === slideId
          ? { ...slide, content: { ...slide.content, ...patch } }
          : slide
      );
      const document = touchMeta({ ...state.document, slides });
      syncSlidesToEditorStore(slides);
      persist(document);
      return { document };
    });
  },

  patchIntroLayout: (slideId, patch) => {
    set((state) => {
      const slides = state.document.slides.map((slide) => {
        if (slide.id !== slideId || !isBookendCategory(slide.category)) return slide;
        const current = getBookendLayout(slide);
        let next =
          typeof patch === 'function'
            ? patch(current)
            : ({ ...current, ...patch } as IntroSlideLayout);
        next = applyImageSwipeCollision(next, state.document);
        next = applyHandleIntroSwipeCollision(next, state.document, slide);
        return {
          ...slide,
          layout: next,
          introVariantCache: syncIntroVariantCacheEntry(slide, next),
        };
      });
      const document = touchMeta({ ...state.document, slides });
      syncSlidesToEditorStore(slides);
      persist(document);
      return { document };
    });
  },

  patchMiddleLayout: (slideId, patch) => {
    set((state) => {
      const slides = state.document.slides.map((slide) => {
        if (slide.id !== slideId || slide.category !== 'middle') return slide;
        const current = getMiddleLayout(slide);
        const next =
          typeof patch === 'function'
            ? patch(current)
            : ({ ...current, ...patch } as MiddleSlideLayout);
        return {
          ...slide,
          layout: next,
          middleVariantCache: syncMiddleVariantCacheWithSharedImage(slide, next),
        };
      });
      const document = touchMeta({ ...state.document, slides });
      syncSlidesToEditorStore(slides);
      persist(document);
      return { document };
    });
  },

  setMiddleVariant: (slideId, variant) => {
    set((state) => {
      const slides = state.document.slides.map((slide) => {
        if (slide.id !== slideId || slide.category !== 'middle') return slide;
        const switched = switchMiddleLayoutVariant(slide, variant);
        const content =
          variant === 'image'
            ? { ...slide.content, showCounter: false }
            : slide.content;
        return {
          ...slide,
          ...switched,
          content,
        };
      });
      const document = touchMeta({ ...state.document, slides });
      syncSlidesToEditorStore(slides);
      persist(document);
      return { document };
    });
  },

  setIntroVariant: (slideId, variant) => {
    set((state) => {
      const slides = state.document.slides.map((slide) => {
        if (slide.id !== slideId || !isBookendCategory(slide.category)) return slide;
        const switched = switchIntroLayoutVariant(slide, variant);
        const layout = getBookendLayout({ ...slide, ...switched });
        const reconciled = applyHandleIntroSwipeCollision(
          layout,
          state.document,
          { ...slide, ...switched }
        );
        return {
          ...slide,
          ...switched,
          layout: reconciled,
          introVariantCache: syncIntroVariantCacheEntry(slide, reconciled),
        };
      });
      const document = touchMeta({ ...state.document, slides });
      syncSlidesToEditorStore(slides);
      persist(document);
      return { document };
    });
  },

  setSwipePlacement: (slideId, placement) => {
    const slide = get().document.slides.find((s) => s.id === slideId);
    if (slide && isBookendCategory(slide.category)) {
      const coerced = coerceSwipePlacementForHandleIntro(
        placement,
        get().document,
        slide
      );
      get().patchIntroLayout(slideId, { swipePlacement: coerced });
      return;
    }
    get().patchIntroLayout(slideId, { swipePlacement: placement });
  },

  reconcileIntroSwipeWithHandleIntro: () => {
    set((state) => {
      let changed = false;
      const slides = state.document.slides.map((slide) => {
        if (!isBookendCategory(slide.category)) return slide;
        const current = getBookendLayout(slide);
        const next = applyHandleIntroSwipeCollision(
          current,
          state.document,
          slide
        );
        if (next === current) return slide;
        changed = true;
        return {
          ...slide,
          layout: next,
          introVariantCache: syncIntroVariantCacheEntry(slide, next),
        };
      });
      if (!changed) return state;
      const document = touchMeta({ ...state.document, slides });
      syncSlidesToEditorStore(slides);
      persist(document);
      return { document };
    });
  },

  upsertAsset: (asset) => {
    set((state) => {
      const assets = { ...state.document.assets, [asset.id]: asset };
      const document = touchMeta({ ...state.document, assets });
      persist(document);
      return { document };
    });
    return asset.id;
  },

  removeAsset: (assetId) => {
    set((state) => {
      const { [assetId]: _, ...rest } = state.document.assets;
      const document = touchMeta({ ...state.document, assets: rest });
      persist(document);
      return { document };
    });
  },

  moveMiddleSlideToFront: (slideId) => {
    set((state) => {
      const next = moveMiddleSlideToMiddleIndex(state.document.slides, slideId, 0);
      if (!next) return state;
      const document = touchMeta({ ...state.document, slides: next });
      syncSlidesToEditorStore(next);
      useEditorStore.getState().selectSlideById(slideId);
      persist(document);
      return { document };
    });
  },

  moveMiddleSlideToBack: (slideId) => {
    set((state) => {
      const middleCount = state.document.slides.filter(
        (s) => s.category === 'middle'
      ).length;
      const next = moveMiddleSlideToMiddleIndex(
        state.document.slides,
        slideId,
        middleCount - 1
      );
      if (!next) return state;
      const document = touchMeta({ ...state.document, slides: next });
      syncSlidesToEditorStore(next);
      useEditorStore.getState().selectSlideById(slideId);
      persist(document);
      return { document };
    });
  },

  duplicateMiddleSlide: (slideId) => {
    set((state) => {
      const source = state.document.slides.find((s) => s.id === slideId);
      if (!source || source.category !== 'middle') return state;
      const duplicate = cloneMiddleDocumentSlide(source);
      const next = insertMiddleSlideAfter(
        state.document.slides,
        slideId,
        duplicate
      );
      if (!next) return state;
      const document = touchMeta({ ...state.document, slides: next });
      syncSlidesToEditorStore(next);
      useEditorStore.getState().selectSlideById(duplicate.id);
      persist(document);
      return { document };
    });
  },

  addMiddleSlideAfter: (slideId) => {
    set((state) => {
      const slide = state.document.slides.find((s) => s.id === slideId);
      if (!slide || slide.category !== 'middle') return state;
      const fresh = createDefaultMiddleSlide();
      const next = insertMiddleSlideAfter(state.document.slides, slideId, fresh);
      if (!next) return state;
      const document = touchMeta({ ...state.document, slides: next });
      syncSlidesToEditorStore(next);
      useEditorStore.getState().selectSlideById(fresh.id);
      persist(document);
      return { document };
    });
  },

  deleteMiddleSlide: (slideId) => {
    set((state) => {
      const result = removeMiddleSlideFromDocument(state.document.slides, slideId);
      if (!result) return state;
      const document = touchMeta({ ...state.document, slides: result.slides });
      syncSlidesToEditorStore(result.slides);
      useEditorStore.getState().selectSlideById(result.focusSlideId);
      persist(document);
      return { document };
    });
  },

  applyBackgroundToAllSlides: (sourceSlideId) => {
    const source = get().document.slides.find((s) => s.id === sourceSlideId);
    if (!source?.layout || !('backgroundImage' in source.layout)) return;
    const bg = source.layout.backgroundImage;
    if (!bg) return;

    const shared = { ...bg, scope: 'document' as const };

    set((state) => {
      const slides = state.document.slides.map((slide) => {
        if (isBookendCategory(slide.category) && isIntroSlideLayout(slide.layout)) {
          return {
            ...slide,
            layout: { ...slide.layout, backgroundImage: { ...shared } },
          };
        }
        return {
          ...slide,
          layout: { backgroundImage: { ...shared } },
        };
      });
      const document = touchMeta({ ...state.document, slides });
      syncSlidesToEditorStore(slides);
      persist(document);
      return { document };
    });
  },

  getDocumentJson: (pretty) => getDocumentJsonString(get().document, pretty),

  getIntroSlide: () => get().document.slides.find((s) => s.category === 'intro'),
}));

export function useIntroDocumentSlide() {
  return useCarouselDocumentStore((s) => s.document.slides.find((slide) => slide.category === 'intro'));
}
