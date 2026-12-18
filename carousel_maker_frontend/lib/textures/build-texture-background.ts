import type { CSSProperties } from 'react';
import { normalizeHex } from '@/lib/theme/slide-colors';
import { getTextureAssetUrl } from './catalog';
import type { CarouselTexture } from './types';

export interface TextureBackgroundLayers {
  base: CSSProperties;
  overlay: CSSProperties;
}

function buildTextureMaskOverlay(
  texture: CarouselTexture,
  foregroundHex: string,
  opacity: number
): CSSProperties {
  const url = getTextureAssetUrl(texture);
  const fg = normalizeHex(foregroundHex);

  return {
    backgroundColor: fg,
    maskImage: `url("${url}")`,
    WebkitMaskImage: `url("${url}")`,
    maskSize: 'cover',
    WebkitMaskSize: 'cover',
    maskPosition: 'center',
    WebkitMaskPosition: 'center',
    maskRepeat: 'no-repeat',
    WebkitMaskRepeat: 'no-repeat',
    opacity: Math.max(0.05, Math.min(1, opacity)),
  };
}

export function buildTextureBackgroundLayers(
  texture: CarouselTexture,
  backgroundHex: string,
  foregroundHex: string,
  opacity: number
): TextureBackgroundLayers {
  return {
    base: {
      backgroundColor: normalizeHex(backgroundHex),
    },
    overlay: buildTextureMaskOverlay(texture, foregroundHex, opacity),
  };
}

/** Single-element preview (background + masked texture dots). */
export function buildTexturePreviewStyle(
  texture: CarouselTexture,
  backgroundHex: string,
  foregroundHex: string,
  opacity: number
): CSSProperties {
  const { base, overlay } = buildTextureBackgroundLayers(
    texture,
    backgroundHex,
    foregroundHex,
    opacity
  );

  return {
    ...base,
    position: 'relative',
    overflow: 'hidden',
  };
}

export function buildTexturePreviewOverlayStyle(
  texture: CarouselTexture,
  foregroundHex: string,
  opacity: number
): CSSProperties {
  return {
    ...buildTextureMaskOverlay(texture, foregroundHex, opacity),
    position: 'absolute',
    inset: 0,
  };
}
