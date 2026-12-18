import type { SlideCategory } from '@/lib/editor/types';

export type BookendSlideCategory = 'intro' | 'outro';

export type BookendSlideType =
  | 'intro_standard'
  | 'intro_headshot'
  | 'intro_image'
  | 'outro_standard'
  | 'outro_headshot'
  | 'outro_image';

export function isBookendCategory(
  category: SlideCategory | string
): category is BookendSlideCategory {
  return category === 'intro' || category === 'outro';
}

export function isBookendSlideType(type: string): type is BookendSlideType {
  return (
    type === 'intro_standard' ||
    type === 'intro_headshot' ||
    type === 'intro_image' ||
    type === 'outro_standard' ||
    type === 'outro_headshot' ||
    type === 'outro_image'
  );
}

export function bookendCategoryFromType(type: string): BookendSlideCategory {
  return type.startsWith('outro_') ? 'outro' : 'intro';
}
