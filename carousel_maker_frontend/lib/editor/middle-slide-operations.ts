import { createDefaultMiddleLayout } from '@/lib/editor/carousel-document/middle-layout';
import type { DocumentSlide } from '@/lib/editor/carousel-document/schema';

export const MIN_MIDDLE_SLIDES = 1;

export function createMiddleSlideId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `middle-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function reindexSlideOrders(slides: DocumentSlide[]): DocumentSlide[] {
  return slides.map((slide, index) => ({ ...slide, order: index }));
}

export function getMiddleSlideIndexes(slides: DocumentSlide[]): number[] {
  return slides
    .map((slide, index) => (slide.category === 'middle' ? index : -1))
    .filter((index) => index >= 0);
}

export function countMiddleSlides(slides: DocumentSlide[]): number {
  return slides.filter((slide) => slide.category === 'middle').length;
}

export function createDefaultMiddleSlide(): DocumentSlide {
  return {
    id: createMiddleSlideId(),
    category: 'middle',
    type: 'middle_text',
    order: 0,
    content: {
      title: 'New slide title',
      paragraph: 'Add your message here.',
      showCounter: true,
    },
    layout: createDefaultMiddleLayout('text'),
  };
}

export function cloneMiddleDocumentSlide(slide: DocumentSlide): DocumentSlide {
  const cloned = JSON.parse(JSON.stringify(slide)) as DocumentSlide;
  cloned.id = createMiddleSlideId();
  return cloned;
}

export function moveMiddleSlideToMiddleIndex(
  slides: DocumentSlide[],
  slideId: string,
  targetMiddleIndex: number
): DocumentSlide[] | null {
  const middleIndexes = getMiddleSlideIndexes(slides);
  if (middleIndexes.length === 0) return null;

  const fromArrayIndex = slides.findIndex((s) => s.id === slideId);
  if (fromArrayIndex === -1 || slides[fromArrayIndex]?.category !== 'middle') {
    return null;
  }

  const fromMiddleIndex = middleIndexes.indexOf(fromArrayIndex);
  if (fromMiddleIndex === -1) return null;

  const clampedTarget = Math.max(
    0,
    Math.min(targetMiddleIndex, middleIndexes.length - 1)
  );
  if (fromMiddleIndex === clampedTarget) return slides;

  const next = [...slides];
  const [removed] = next.splice(fromArrayIndex, 1);

  const middleIndexesAfterRemoval = getMiddleSlideIndexes(next);
  const insertAt =
    clampedTarget >= middleIndexesAfterRemoval.length
      ? middleIndexesAfterRemoval[middleIndexesAfterRemoval.length - 1]! + 1
      : middleIndexesAfterRemoval[clampedTarget]!;

  next.splice(insertAt, 0, removed);
  return reindexSlideOrders(next);
}

export function insertMiddleSlideAfter(
  slides: DocumentSlide[],
  afterSlideId: string,
  newSlide: DocumentSlide
): DocumentSlide[] | null {
  const afterIndex = slides.findIndex((s) => s.id === afterSlideId);
  if (afterIndex === -1 || slides[afterIndex]?.category !== 'middle') {
    return null;
  }
  const next = [...slides];
  next.splice(afterIndex + 1, 0, newSlide);
  return reindexSlideOrders(next);
}

export function deleteMiddleSlide(
  slides: DocumentSlide[],
  slideId: string
): { slides: DocumentSlide[]; focusSlideId: string } | null {
  if (countMiddleSlides(slides) <= MIN_MIDDLE_SLIDES) return null;

  const index = slides.findIndex((s) => s.id === slideId);
  if (index === -1 || slides[index]?.category !== 'middle') return null;

  const next = slides.filter((s) => s.id !== slideId);
  const focusSlide =
    next[Math.min(index, next.length - 1)] ?? next[next.length - 1];
  if (!focusSlide) return null;

  return {
    slides: reindexSlideOrders(next),
    focusSlideId: focusSlide.id,
  };
}

export function getMiddleSlidePosition(slides: DocumentSlide[], slideId: string) {
  const middleIndexes = getMiddleSlideIndexes(slides);
  const arrayIndex = slides.findIndex((s) => s.id === slideId);
  const middleIndex = middleIndexes.indexOf(arrayIndex);
  return {
    arrayIndex,
    middleIndex,
    isFirst: middleIndex === 0,
    isLast: middleIndex === middleIndexes.length - 1,
    middleCount: middleIndexes.length,
    canDelete: middleIndexes.length > MIN_MIDDLE_SLIDES,
  };
}
