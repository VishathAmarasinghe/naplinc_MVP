import type {
  HeroImageLayoutConfig,
  SwipePlacement,
} from '@/lib/editor/carousel-document/intro-layout';
import { getHeroImageVertical } from '@/lib/editor/carousel-document/hero-image-frame';

export type IntroImageCorner = 'bottom_left' | 'bottom_right' | 'top_left' | 'top_right';

/** Which corner (if any) the hero image occupies. */
export function getHeroImageCorner(hero: HeroImageLayoutConfig): IntroImageCorner | null {
  const vertical = getHeroImageVertical(hero);
  if (hero.side === 'center') return null;
  if (vertical === 'bottom' && hero.side === 'right') return 'bottom_right';
  if (vertical === 'bottom' && hero.side === 'left') return 'bottom_left';
  if (vertical === 'top' && hero.side === 'right') return 'top_right';
  if (vertical === 'top' && hero.side === 'left') return 'top_left';
  return null;
}

/**
 * Move swipe when it would sit under the hero frame corner.
 * Does not change text layout — text layer is independent.
 */
export function repositionSwipeForHeroImage(
  placement: SwipePlacement,
  hero: HeroImageLayoutConfig
): SwipePlacement {
  const corner = getHeroImageCorner(hero);

  if (corner === 'bottom_right' && placement === 'bottom_right') {
    return 'in_flow';
  }
  if (corner === 'bottom_left' && placement === 'bottom_left') {
    return 'bottom_right';
  }
  if (corner === 'top_right' && placement === 'bottom_right') {
    return 'in_flow';
  }
  if (corner === 'top_left' && placement === 'bottom_left') {
    return 'bottom_right';
  }

  return placement;
}

export function resolveEffectiveSwipePlacement(
  storedPlacement: SwipePlacement,
  hero: HeroImageLayoutConfig
): SwipePlacement {
  return repositionSwipeForHeroImage(storedPlacement, hero);
}
