import { getMiddleLayout } from '@/lib/editor/carousel-document/middle-layout';
import type { EditorSlide, SlideTypeKey } from '@/lib/editor/types';

export type MiddleLayoutVariant = 'text' | 'text_image' | 'image';

export function middleLayoutVariantFromType(type: string): MiddleLayoutVariant {
  if (type === 'middle_image') return 'image';
  if (type === 'middle_text_image') return 'text_image';
  return 'text';
}

export function middleTypeFromVariant(variant: MiddleLayoutVariant): SlideTypeKey {
  switch (variant) {
    case 'text_image':
      return 'middle_text_image';
    case 'image':
      return 'middle_image';
    default:
      return 'middle_text';
  }
}

export function isMiddleImageOnlySlide(
  slide: Pick<EditorSlide, 'type' | 'layout'>
): boolean {
  if (slide.type === 'middle_image') return true;
  const layout = getMiddleLayout(slide);
  return layout.variant === 'image';
}

/** Middle slides show a counter unless hidden or image-only. */
export function isMiddleSlideCounterVisible(
  slide: Pick<EditorSlide, 'type' | 'layout' | 'content'>
): boolean {
  if (isMiddleImageOnlySlide(slide)) return false;
  return slide.content.showCounter !== false;
}
