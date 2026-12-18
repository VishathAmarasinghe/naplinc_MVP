'use client';

import { useSlideTextEditStore } from '@/store/slide-text-edit-store';
import type { SlideTextTarget } from '@/store/slide-text-edit-store';

function targetsSlide(target: SlideTextTarget | null, slideId: string): boolean {
  return target?.slideId === slideId;
}

/** True when the user is editing or targeting text on this slide (image should not intercept). */
export function useIsSlideTextEditing(slideId: string): boolean {
  return useSlideTextEditStore((s) => {
    if (targetsSlide(s.focused, slideId)) return true;
    if (targetsSlide(s.pinnedTarget, slideId)) return true;
    if (targetsSlide(s.hovered, slideId)) return true;
    return false;
  });
}

/** True when a text field on this slide has focus (stricter — blocks split image pan/zoom). */
export function useIsSlideTextFocused(slideId: string): boolean {
  return useSlideTextEditStore((s) => {
    if (targetsSlide(s.focused, slideId)) return true;
    if (targetsSlide(s.pinnedTarget, slideId)) return true;
    return false;
  });
}
