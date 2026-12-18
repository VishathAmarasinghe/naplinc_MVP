import type { EffectiveSlideLayout } from '@/lib/editor/layout-engine';
import type { MiddleSlideLayout } from '@/lib/editor/carousel-document/middle-layout';
import type { CarouselDocument } from '@/lib/editor/carousel-document/schema';
import type { EditorSlide } from '@/lib/editor/types';

export interface MiddleSlideRenderContext {
  slide: EditorSlide;
  document: CarouselDocument;
  layout: MiddleSlideLayout;
  effective: EffectiveSlideLayout;
  width: number;
  height: number;
  scale: number;
  isActive: boolean;
  isSelected: boolean;
  onSelect: () => void;
  textColor: string;
  accentColor: string;
  headingFontFamily: string;
  headingFontWeight: string;
  bodyFontFamily: string;
  bodyFontWeight: string;
  uppercaseTitles: boolean;
  titlePt: number;
  bodyPt: number;
  counterLabel?: string;
  counter: boolean;
  chromeColors: { accent: string; background: string; text: string };
}
