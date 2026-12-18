import type { EditorSlide } from '@/lib/editor/types';
import type { SlideHandleIntroState } from '@/lib/editor/slide-handle-intro';

export function shouldShowHandleIntro(
  slide: EditorSlide,
  state: SlideHandleIntroState
): boolean {
  const config = state.brandType === 'personal' ? state.personal : state.business;
  if (!config.enabled) return false;
  if (config.introOutroOnly && slide.category === 'middle') return false;
  return true;
}

export function hasPersonalHandleContent(
  personal: SlideHandleIntroState['personal'],
  headshotUrl: string | null
): boolean {
  return Boolean(headshotUrl || personal.name.trim() || personal.handle.trim());
}

export function hasBusinessHandleContent(
  business: SlideHandleIntroState['business'],
  logoUrl: string | null
): boolean {
  return Boolean(logoUrl || business.websiteUrl.trim());
}
