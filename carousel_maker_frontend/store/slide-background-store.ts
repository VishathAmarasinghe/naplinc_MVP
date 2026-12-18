'use client';

import { create } from 'zustand';
import {
  DEFAULT_LINEAR_GRADIENT,
  DEFAULT_RADIAL_GRADIENT,
  LINEAR_HORIZONTAL_ANGLE,
  LINEAR_VERTICAL_ANGLE,
  type LinearGradientSettings,
  type RadialGradientSettings,
} from '@/lib/gradients/adjustable-gradient';
import { getGradientById } from '@/lib/gradients';
import { getPatternById } from '@/lib/patterns';
import { DEFAULT_PATTERN_OPACITY } from '@/lib/patterns/catalog';
import {
  DEFAULT_TEXTURE_OPACITY,
  getTextureById,
  getTextureDefaultOpacity,
} from '@/lib/textures/catalog';
import type { SlideBackgroundState } from '@/lib/patterns/types';
import { useSlideTextEditStore } from '@/store/slide-text-edit-store';

interface SlideBackgroundStore extends SlideBackgroundState {
  applyPattern: (patternId: string) => void;
  applyTexture: (textureId: string) => void;
  applyLinearGradient: (orientation: 'vertical' | 'horizontal') => void;
  applyRadialGradient: () => void;
  applyGradientPreset: (presetId: string) => void;
  clearEffect: () => void;
  setOpacity: (opacity: number) => void;
  setForegroundColor: (color: string | null) => void;
  setLinearGradient: (patch: Partial<LinearGradientSettings>) => void;
  setRadialGradient: (patch: Partial<RadialGradientSettings>) => void;
}

const initialState: SlideBackgroundState = {
  effectType: null,
  patternId: null,
  textureId: null,
  gradientPresetId: null,
  gradientKind: null,
  linearGradient: { ...DEFAULT_LINEAR_GRADIENT },
  radialGradient: { ...DEFAULT_RADIAL_GRADIENT },
  opacity: DEFAULT_PATTERN_OPACITY,
  foregroundColor: null,
};

export function getBackgroundEffectLabel(state: SlideBackgroundState): string | null {
  if (state.effectType === 'pattern' && state.patternId) {
    return getPatternById(state.patternId)?.name ?? null;
  }
  if (state.effectType === 'texture' && state.textureId) {
    return getTextureById(state.textureId)?.name ?? null;
  }
  if (state.effectType !== 'gradient') return null;

  if (state.gradientKind === 'linear') {
    const dir =
      state.linearGradient.angle === LINEAR_HORIZONTAL_ANGLE
        ? 'Horizontal'
        : state.linearGradient.angle === LINEAR_VERTICAL_ANGLE
          ? 'Vertical'
          : `${state.linearGradient.angle}°`;
    return `Linear ${dir}`;
  }

  if (state.gradientKind === 'radial') {
    return 'Radial';
  }

  if (state.gradientPresetId) {
    return getGradientById(state.gradientPresetId)?.name ?? null;
  }

  return null;
}

export const useSlideBackgroundStore = create<SlideBackgroundStore>((set) => ({
  ...initialState,

  applyPattern: (patternId) =>
    set({
      effectType: 'pattern',
      patternId,
      textureId: null,
      gradientPresetId: null,
      gradientKind: null,
      opacity: DEFAULT_PATTERN_OPACITY,
    }),

  applyTexture: (textureId) => {
    const texture = getTextureById(textureId);
    set({
      effectType: 'texture',
      patternId: null,
      textureId,
      gradientPresetId: null,
      gradientKind: null,
      opacity: texture ? getTextureDefaultOpacity(texture) : DEFAULT_TEXTURE_OPACITY,
      foregroundColor: null,
    });
  },

  applyLinearGradient: (orientation) =>
    set({
      effectType: 'gradient',
      patternId: null,
      textureId: null,
      gradientPresetId: null,
      gradientKind: 'linear',
      linearGradient: {
        ...DEFAULT_LINEAR_GRADIENT,
        angle:
          orientation === 'horizontal' ? LINEAR_HORIZONTAL_ANGLE : LINEAR_VERTICAL_ANGLE,
      },
    }),

  applyRadialGradient: () =>
    set({
      effectType: 'gradient',
      patternId: null,
      textureId: null,
      gradientPresetId: null,
      gradientKind: 'radial',
      radialGradient: { ...DEFAULT_RADIAL_GRADIENT },
    }),

  applyGradientPreset: (gradientPresetId) =>
    set({
      effectType: 'gradient',
      patternId: null,
      textureId: null,
      gradientPresetId,
      gradientKind: 'preset',
    }),

  clearEffect: () => {
    useSlideTextEditStore.getState().clearFocus();
    set({
      ...initialState,
      linearGradient: { ...DEFAULT_LINEAR_GRADIENT },
      radialGradient: { ...DEFAULT_RADIAL_GRADIENT },
    });
  },

  setOpacity: (opacity) => set({ opacity }),

  setForegroundColor: (foregroundColor) => set({ foregroundColor }),

  setLinearGradient: (patch) =>
    set((state) => ({
      linearGradient: { ...state.linearGradient, ...patch },
    })),

  setRadialGradient: (patch) =>
    set((state) => ({
      radialGradient: { ...state.radialGradient, ...patch },
    })),
}));
