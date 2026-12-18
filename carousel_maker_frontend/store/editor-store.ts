'use client';

import { create } from 'zustand';
import { DEFAULT_CANVAS_FORMAT_ID, type CanvasFormatId } from '@/lib/editor/canvas-format';
import { MOCK_SLIDES } from '@/lib/editor/mock-document';
import type { SlideContent, EditorSlide } from '@/lib/editor/types';
import type { SlideTextField } from '@/lib/editor/slide-text';
import { useSlideTextEditStore } from '@/store/slide-text-edit-store';
import { useCarouselDocumentStore } from '@/store/carousel-document-store';

interface EditorState {
  slides: EditorSlide[];
  activeIndex: number;
  /** Set when user clicks a slide; drives right inspector visibility. */
  selectedSlideId: string | null;
  canvasFormatId: CanvasFormatId;

  setSlides: (slides: EditorSlide[]) => void;
  setCanvasFormatId: (formatId: CanvasFormatId) => void;
  setActiveIndex: (index: number) => void;
  selectSlideById: (slideId: string) => void;
  selectSlideByIndex: (index: number) => void;
  clearSelection: () => void;
  goToNext: () => void;
  goToPrevious: () => void;
  updateSlideField: (
    slideId: string,
    field: SlideTextField,
    html: string
  ) => void;
  updateSlideContent: (slideId: string, patch: Partial<SlideContent>) => void;
  setSlideTextFieldEnabled: (
    slideId: string,
    field: SlideTextField,
    enabled: boolean
  ) => void;
}

function clampIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  return Math.max(0, Math.min(index, length - 1));
}

export const useEditorStore = create<EditorState>((set, get) => ({
  slides: MOCK_SLIDES,
  activeIndex: 0,
  selectedSlideId: null,
  canvasFormatId: DEFAULT_CANVAS_FORMAT_ID,

  setCanvasFormatId: (canvasFormatId) => set({ canvasFormatId }),

  setSlides: (slides) =>
    set((state) => ({
      slides,
      activeIndex: clampIndex(state.activeIndex, slides.length),
    })),

  setActiveIndex: (index) => {
    const { slides } = get();
    const next = clampIndex(index, slides.length);
    set({ activeIndex: next });
  },

  selectSlideById: (slideId) => {
    const { slides } = get();
    const index = slides.findIndex((s) => s.id === slideId);
    if (index === -1) return;
    set({ activeIndex: index, selectedSlideId: slideId });
  },

  selectSlideByIndex: (index) => {
    const { slides, activeIndex } = get();
    const next = clampIndex(index, slides.length);
    const slide = slides[next];
    if (!slide) return;
    if (next !== activeIndex) {
      useSlideTextEditStore.getState().clearFocus();
    }
    set({ activeIndex: next, selectedSlideId: slide.id });
  },

  clearSelection: () => {
    useSlideTextEditStore.getState().clearFocus();
    set({ selectedSlideId: null });
  },

  goToNext: () => {
    const { activeIndex, slides, selectedSlideId } = get();
    const next = clampIndex(activeIndex + 1, slides.length);
    const slide = slides[next];
    set({
      activeIndex: next,
      selectedSlideId: selectedSlideId && slide ? slide.id : selectedSlideId,
    });
  },

  goToPrevious: () => {
    const { activeIndex, slides, selectedSlideId } = get();
    const next = clampIndex(activeIndex - 1, slides.length);
    const slide = slides[next];
    set({
      activeIndex: next,
      selectedSlideId: selectedSlideId && slide ? slide.id : selectedSlideId,
    });
  },

  updateSlideField: (slideId, field, html) => {
    set((state) => ({
      slides: state.slides.map((slide) => {
        if (slide.id !== slideId) return slide;
        return {
          ...slide,
          content: {
            ...slide.content,
            [field]: html,
          },
        };
      }),
    }));
    useCarouselDocumentStore.getState().patchSlideContent(slideId, { [field]: html });
  },

  updateSlideContent: (slideId, patch) => {
    set((state) => ({
      slides: state.slides.map((slide) => {
        if (slide.id !== slideId) return slide;
        return {
          ...slide,
          content: { ...slide.content, ...patch },
        };
      }),
    }));
    useCarouselDocumentStore.getState().patchSlideContent(slideId, patch);
  },

  setSlideTextFieldEnabled: (slideId, field, enabled) => {
    if (!enabled) {
      const focused = useSlideTextEditStore.getState().focused;
      if (focused?.slideId === slideId && focused.field === field) {
        useSlideTextEditStore.getState().clearFocus();
      }
    }
    set((state) => ({
      slides: state.slides.map((slide) => {
        if (slide.id !== slideId) return slide;
        return {
          ...slide,
          content: {
            ...slide.content,
            enabledFields: {
              ...slide.content.enabledFields,
              [field]: enabled,
            },
          },
        };
      }),
    }));
  },
}));

export function useSelectedSlide(): EditorSlide | null {
  const slides = useEditorStore((s) => s.slides);
  const selectedSlideId = useEditorStore((s) => s.selectedSlideId);
  if (!selectedSlideId) return null;
  return slides.find((s) => s.id === selectedSlideId) ?? null;
}
