export type GradientFamily = 'linear' | 'radial' | 'conic' | 'special';

export interface CarouselGradient {
  id: string;
  name: string;
  family: GradientFamily;
  featured: boolean;
  /** CSS gradient with __BG__ and __ACCENT__ palette placeholders. */
  css: string;
}

export interface GradientCatalog {
  version: number;
  gradients: CarouselGradient[];
}
