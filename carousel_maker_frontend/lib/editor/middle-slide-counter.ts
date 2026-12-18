import { isMiddleSlideCounterVisible } from '@/lib/editor/middle-slide';
import type { EditorSlide } from '@/lib/editor/types';

type SlideCounterInput = Pick<EditorSlide, 'id' | 'category' | 'type' | 'layout' | 'content'>;

/**
 * Assigns sequential counter labels (1, 2, 3…) to middle slides that show a counter.
 * Hidden slides are skipped; later slides renumber automatically.
 */
export function buildMiddleCounterLabelMap(
  slides: SlideCounterInput[]
): Map<string, string> {
  const labels = new Map<string, string>();
  let counter = 0;

  for (const slide of slides) {
    if (slide.category !== 'middle') continue;
    if (!isMiddleSlideCounterVisible(slide)) continue;
    counter += 1;
    labels.set(slide.id, String(counter));
  }

  return labels;
}

export function getMiddleSlideCounterLabel(
  slides: SlideCounterInput[],
  slideId: string
): string | undefined {
  return buildMiddleCounterLabelMap(slides).get(slideId);
}
