import type { EditorSlide } from '@/lib/editor/types';
import type { EffectiveSlideLayout } from '@/lib/editor/layout-engine';
import type { IntroSlideLayout } from '@/lib/editor/carousel-document/intro-layout';
import type { CarouselDocument } from '@/lib/editor/carousel-document/schema';
import type { ChromeColorPair } from '@/lib/editor/build-chrome-style';

export interface IntroSlideRenderContext {
  slide: EditorSlide;
  document: CarouselDocument;
  layout: IntroSlideLayout;
  effective: EffectiveSlideLayout;
  width: number;
  height: number;
  scale: number;
  isActive: boolean;
  isSelected: boolean;
  onSelect: () => void;
  textColor: string;
  accentColor: string;
  background: string;
  headingFontFamily: string;
  headingFontWeight: string;
  bodyFontFamily: string;
  bodyFontWeight: string;
  uppercaseTitles: boolean;
  headingPt: number;
  bodyPt: number;
  taglinePt: number;
  chromeColors: ChromeColorPair;
  counterLabel?: string;
  counter: boolean;
}
