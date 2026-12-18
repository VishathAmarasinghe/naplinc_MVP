'use client';

import { BookendInspectorSection } from '@/components/editor/right-inspector/bookend/bookend-inspector-section';
import type { EditorSlide } from '@/lib/editor/types';

interface IntroInspectorSectionProps {
  slide: EditorSlide;
}

export function IntroInspectorSection({ slide }: IntroInspectorSectionProps) {
  return <BookendInspectorSection slide={slide} />;
}
