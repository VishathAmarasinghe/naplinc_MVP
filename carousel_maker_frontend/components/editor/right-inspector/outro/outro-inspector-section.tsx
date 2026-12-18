'use client';

import { BookendInspectorSection } from '@/components/editor/right-inspector/bookend/bookend-inspector-section';
import type { EditorSlide } from '@/lib/editor/types';

interface OutroInspectorSectionProps {
  slide: EditorSlide;
}

export function OutroInspectorSection({ slide }: OutroInspectorSectionProps) {
  return <BookendInspectorSection slide={slide} />;
}
