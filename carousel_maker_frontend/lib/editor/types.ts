import type {
  IntroSlideLayout,
  IntroVariantLayoutCache,
  BackgroundImageConfig,
} from '@/lib/editor/carousel-document/intro-layout';
import type {
  MiddleSlideLayout,
  MiddleVariantLayoutCache,
} from '@/lib/editor/carousel-document/middle-layout';

export type SlideCategory = 'intro' | 'middle' | 'outro';

export type SlideTypeKey =
  | 'intro_standard'
  | 'intro_headshot'
  | 'intro_image'
  | 'middle_text'
  | 'middle_text_image'
  | 'middle_image'
  | 'outro_standard'
  | 'outro_headshot'
  | 'outro_image';

export type SlideTextFieldKey =
  | 'tagline'
  | 'title'
  | 'paragraph'
  | 'swipeLabel';

export interface SlideContent {
  tagline?: string;
  title: string;
  paragraph: string;
  /** Intro/outro footer — swipe or call-to-action label (inside corner element). */
  swipeLabel?: string;
  showCounter?: boolean;
  /** Per-field visibility/editability. Omitted or true = enabled (default). */
  enabledFields?: Partial<Record<SlideTextFieldKey, boolean>>;
}

export type SlideLayout =
  | IntroSlideLayout
  | MiddleSlideLayout
  | { backgroundImage?: BackgroundImageConfig };

export interface EditorSlide {
  id: string;
  category: SlideCategory;
  type: SlideTypeKey;
  order: number;
  content: SlideContent;
  layout?: SlideLayout;
  introVariantCache?: IntroVariantLayoutCache;
  middleVariantCache?: MiddleVariantLayoutCache;
}
