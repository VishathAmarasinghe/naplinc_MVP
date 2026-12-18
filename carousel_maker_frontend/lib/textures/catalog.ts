import raw from './textures.json';
import type { CarouselTexture, TextureCatalog, TextureColorSource } from './types';

const catalog = raw as TextureCatalog;

export const TEXTURE_CATALOG = catalog;
export const DEFAULT_TEXTURE_OPACITY = catalog.defaultOpacity;
export const CAROUSEL_TEXTURES: CarouselTexture[] = catalog.textures;
export const FEATURED_TEXTURES = CAROUSEL_TEXTURES.filter((t) => t.featured);
export const OTHER_TEXTURES = CAROUSEL_TEXTURES.filter((t) => !t.featured);

const byId = new Map(CAROUSEL_TEXTURES.map((t) => [t.id, t]));

export function getTextureById(id: string): CarouselTexture | undefined {
  return byId.get(id);
}

export function getTextureAssetUrl(texture: CarouselTexture): string {
  return `/textures/${texture.assetPath}`;
}

export function getTextureColorSource(texture: CarouselTexture): TextureColorSource {
  return texture.colorSource ?? 'text';
}

export function getTextureDefaultOpacity(texture: CarouselTexture): number {
  return texture.defaultOpacity ?? DEFAULT_TEXTURE_OPACITY;
}

export function resolveTextureForegroundColor(
  texture: CarouselTexture,
  backgroundColor: string,
  textColor: string,
  accentColor: string,
  foregroundOverride: string | null
): string {
  if (foregroundOverride !== null) return foregroundOverride;

  const source = getTextureColorSource(texture);
  if (source === 'accent') return accentColor;
  if (source === 'background') return backgroundColor;
  return textColor;
}

export function getTexturePaletteColorLabel(source: TextureColorSource): string {
  switch (source) {
    case 'accent':
      return 'accent color';
    case 'background':
      return 'background color';
    default:
      return 'text color';
  }
}
