import raw from './gradients.json';
import type { CarouselGradient, GradientCatalog, GradientFamily } from './types';

const catalog = raw as GradientCatalog;

export const GRADIENT_CATALOG = catalog;
export const CAROUSEL_GRADIENTS: CarouselGradient[] = catalog.gradients;
export const FEATURED_GRADIENTS = CAROUSEL_GRADIENTS.filter((g) => g.featured);
export const OTHER_GRADIENTS = CAROUSEL_GRADIENTS.filter((g) => !g.featured);

const byId = new Map(CAROUSEL_GRADIENTS.map((g) => [g.id, g]));

export function getGradientById(id: string): CarouselGradient | undefined {
  return byId.get(id);
}

export function getGradientsByFamily(family: GradientFamily): CarouselGradient[] {
  return CAROUSEL_GRADIENTS.filter((g) => g.family === family);
}
