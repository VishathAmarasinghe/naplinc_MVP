export type TextureColorSource = 'text' | 'accent' | 'background';

export interface CarouselTexture {
  id: string;
  name: string;
  featured: boolean;
  /** Path under `/textures/` (served from `public/textures/`). */
  assetPath: string;
  /** Palette color used for texture dots when no custom override is set. */
  colorSource?: TextureColorSource;
  /** Per-texture default opacity (0–1). Falls back to catalog default. */
  defaultOpacity?: number;
}

export interface TextureCatalog {
  version: number;
  defaultOpacity: number;
  textures: CarouselTexture[];
}
