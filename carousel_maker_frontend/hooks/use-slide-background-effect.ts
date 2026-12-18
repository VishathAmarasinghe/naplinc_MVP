'use client';

import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import { buildAdjustableGradientCss } from '@/lib/gradients/adjustable-gradient';
import { buildGradientBackgroundStyle, getGradientById } from '@/lib/gradients';
import { buildPatternBackgroundStyle, getPatternById } from '@/lib/patterns';
import {
  buildTextureBackgroundLayers,
  getTextureById,
  resolveTextureForegroundColor,
} from '@/lib/textures';
import { useSlideBackgroundStore } from '@/store/slide-background-store';
import { useSlideThemeStore } from '@/store/slide-theme-store';

export interface SlideBackgroundLayers {
  /** Solid fill or combined pattern/gradient style. */
  base: CSSProperties;
  /** Texture image overlay (opacity applied here). */
  overlay: CSSProperties | null;
}

export function useSlideBackgroundLayers(): SlideBackgroundLayers {
  const background = useSlideThemeStore((s) => s.background);
  const textColor = useSlideThemeStore((s) => s.textColor);
  const accentColor = useSlideThemeStore((s) => s.accentColor);
  const effectType = useSlideBackgroundStore((s) => s.effectType);
  const patternId = useSlideBackgroundStore((s) => s.patternId);
  const textureId = useSlideBackgroundStore((s) => s.textureId);
  const gradientKind = useSlideBackgroundStore((s) => s.gradientKind);
  const gradientPresetId = useSlideBackgroundStore((s) => s.gradientPresetId);
  const linearGradient = useSlideBackgroundStore((s) => s.linearGradient);
  const radialGradient = useSlideBackgroundStore((s) => s.radialGradient);
  const opacity = useSlideBackgroundStore((s) => s.opacity);
  const foregroundColor = useSlideBackgroundStore((s) => s.foregroundColor);

  return useMemo(() => {
    if (effectType === 'texture' && textureId) {
      const texture = getTextureById(textureId);
      if (texture) {
        const fg = resolveTextureForegroundColor(
          texture,
          background,
          textColor,
          accentColor,
          foregroundColor
        );
        return buildTextureBackgroundLayers(texture, background, fg, opacity);
      }
    }

    if (effectType === 'gradient') {
      if (gradientKind === 'linear') {
        return {
          base: {
            background: buildAdjustableGradientCss(
              'linear',
              linearGradient,
              background,
              accentColor
            ),
          },
          overlay: null,
        };
      }

      if (gradientKind === 'radial') {
        return {
          base: {
            background: buildAdjustableGradientCss(
              'radial',
              radialGradient,
              background,
              accentColor
            ),
          },
          overlay: null,
        };
      }

      if (gradientKind === 'preset' && gradientPresetId) {
        const gradient = getGradientById(gradientPresetId);
        if (gradient) {
          return { base: buildGradientBackgroundStyle(gradient, background, accentColor), overlay: null };
        }
      }
    }

    if (effectType === 'pattern' && patternId) {
      const pattern = getPatternById(patternId);
      if (pattern) {
        const fg = foregroundColor ?? textColor;
        return {
          base: buildPatternBackgroundStyle(pattern, background, fg, opacity),
          overlay: null,
        };
      }
    }

    return { base: { backgroundColor: background }, overlay: null };
  }, [
    background,
    textColor,
    accentColor,
    effectType,
    patternId,
    textureId,
    gradientKind,
    gradientPresetId,
    linearGradient,
    radialGradient,
    opacity,
    foregroundColor,
  ]);
}

/** @deprecated Use `useSlideBackgroundLayers` for texture overlay support. */
export function useSlideBackgroundEffect(): CSSProperties {
  const { base, overlay } = useSlideBackgroundLayers();
  if (!overlay) return base;
  return { ...base, ...overlay };
}
