'use client';

import { useState } from 'react';
import { ChevronDown, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  BackgroundEffectDialog,
  type EffectTab,
} from '@/components/editor/left-sidebar/background-effects/background-effect-dialog';
import { GradientAdjustmentPanel } from '@/components/editor/left-sidebar/background-effects/gradient-adjustment-panel';
import { SidebarSection } from '@/components/editor/left-sidebar/sidebar-section';
import { DEFAULT_PATTERN_OPACITY } from '@/lib/patterns/catalog';
import {
  getTextureById,
  getTextureColorSource,
  getTextureDefaultOpacity,
  getTexturePaletteColorLabel,
  resolveTextureForegroundColor,
} from '@/lib/textures/catalog';
import { normalizeHex } from '@/lib/theme/slide-colors';
import { cn } from '@/lib/utils';
import {
  getBackgroundEffectLabel,
  useSlideBackgroundStore,
} from '@/store/slide-background-store';
import { useSlideThemeStore } from '@/store/slide-theme-store';

export function BackgroundEffectsPanel() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogTab, setDialogTab] = useState<EffectTab>('patterns');

  const effectType = useSlideBackgroundStore((s) => s.effectType);
  const patternId = useSlideBackgroundStore((s) => s.patternId);
  const textureId = useSlideBackgroundStore((s) => s.textureId);
  const gradientKind = useSlideBackgroundStore((s) => s.gradientKind);
  const gradientPresetId = useSlideBackgroundStore((s) => s.gradientPresetId);
  const linearGradient = useSlideBackgroundStore((s) => s.linearGradient);
  const radialGradient = useSlideBackgroundStore((s) => s.radialGradient);
  const opacity = useSlideBackgroundStore((s) => s.opacity);
  const foregroundColor = useSlideBackgroundStore((s) => s.foregroundColor);
  const clearEffect = useSlideBackgroundStore((s) => s.clearEffect);
  const setOpacity = useSlideBackgroundStore((s) => s.setOpacity);
  const setForegroundColor = useSlideBackgroundStore((s) => s.setForegroundColor);

  const background = useSlideThemeStore((s) => s.background);
  const textColor = useSlideThemeStore((s) => s.textColor);
  const accentColor = useSlideThemeStore((s) => s.accentColor);

  const activeTexture = textureId ? getTextureById(textureId) : undefined;
  const textureColorSource = activeTexture ? getTextureColorSource(activeTexture) : 'text';
  const texturePaletteColorLabel = getTexturePaletteColorLabel(textureColorSource);
  const textureResolvedForeground = activeTexture
    ? resolveTextureForegroundColor(
        activeTexture,
        background,
        textColor,
        accentColor,
        foregroundColor
      )
    : textColor;

  const effectLabel = getBackgroundEffectLabel({
    effectType,
    patternId,
    textureId,
    gradientPresetId,
    gradientKind,
    linearGradient,
    radialGradient,
    opacity,
    foregroundColor,
  });
  const hasEffect = Boolean(effectType);
  const hasPattern = effectType === 'pattern' && Boolean(patternId);
  const hasTexture = effectType === 'texture' && Boolean(textureId);
  const hasAdjustableGradient =
    effectType === 'gradient' && (gradientKind === 'linear' || gradientKind === 'radial');
  const resolvedForeground = foregroundColor ?? textColor;

  return (
    <SidebarSection title="BACKGROUND EFFECTS" defaultOpen>
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            className="h-auto min-w-0 flex-1 justify-between border-border py-2.5 text-left font-normal hover:border-primary/40 hover:bg-primary/5"
            size="sm"
            onClick={() => {
              const tab: EffectTab =
                effectType === 'gradient'
                  ? 'gradients'
                  : effectType === 'texture'
                    ? 'textures'
                    : 'patterns';
              setDialogTab(tab);
              setDialogOpen(true);
            }}
          >
            <span className="truncate text-xs">
              {effectLabel ?? 'Select background effect'}
            </span>
            <ChevronDown className="size-4 shrink-0 opacity-50" />
          </Button>
          {hasEffect ? (
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-9 shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
              aria-label="Remove background effect"
              onClick={() => clearEffect()}
            >
              <Trash2 className="size-4" />
            </Button>
          ) : null}
        </div>

        <BackgroundEffectDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          initialTab={dialogTab}
        />

        {hasPattern ? (
          <div className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="pattern-opacity"
                  className="text-xs font-medium text-foreground"
                >
                  Pattern opacity
                </label>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {opacity.toFixed(2)}
                </span>
              </div>
              <input
                id="pattern-opacity"
                type="range"
                min={0.01}
                max={0.2}
                step={0.01}
                value={opacity}
                onChange={(e) => setOpacity(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-primary"
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-foreground">Pattern color</p>
              <div className="flex items-center gap-2">
                <label
                  className={cn(
                    'relative flex size-9 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-border',
                    foregroundColor === null && 'ring-2 ring-primary/40'
                  )}
                  title="Pattern foreground color"
                >
                  <input
                    type="color"
                    value={resolvedForeground}
                    onChange={(e) => setForegroundColor(normalizeHex(e.target.value))}
                    className="absolute inset-0 size-full cursor-pointer opacity-0"
                  />
                  <span
                    className="size-full"
                    style={{ backgroundColor: resolvedForeground }}
                    aria-hidden
                  />
                </label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className={cn(
                    'h-9 flex-1 text-xs',
                    foregroundColor === null && 'border-primary/50 bg-primary/10 text-primary'
                  )}
                  onClick={() => setForegroundColor(null)}
                >
                  Use text color
                </Button>
              </div>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 w-full text-xs text-muted-foreground"
              onClick={() => {
                setOpacity(DEFAULT_PATTERN_OPACITY);
                setForegroundColor(null);
              }}
            >
              Reset pattern style
            </Button>
          </div>
        ) : hasTexture ? (
          <div className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="texture-opacity"
                  className="text-xs font-medium text-foreground"
                >
                  Texture opacity
                </label>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {opacity.toFixed(2)}
                </span>
              </div>
              <input
                id="texture-opacity"
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={opacity}
                onChange={(e) => setOpacity(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-primary"
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-foreground">Texture color</p>
              <div className="flex items-center gap-2">
                <label
                  className={cn(
                    'relative flex size-9 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-border',
                    foregroundColor === null && 'ring-2 ring-primary/40'
                  )}
                  title="Texture dot color"
                >
                  <input
                    type="color"
                    value={textureResolvedForeground}
                    onChange={(e) => setForegroundColor(normalizeHex(e.target.value))}
                    className="absolute inset-0 size-full cursor-pointer opacity-0"
                  />
                  <span
                    className="size-full"
                    style={{ backgroundColor: textureResolvedForeground }}
                    aria-hidden
                  />
                </label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className={cn(
                    'h-9 flex-1 text-xs',
                    foregroundColor === null && 'border-primary/50 bg-primary/10 text-primary'
                  )}
                  onClick={() => setForegroundColor(null)}
                >
                  Use {texturePaletteColorLabel}
                </Button>
              </div>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 w-full text-xs text-muted-foreground"
              onClick={() => {
                if (activeTexture) {
                  setOpacity(getTextureDefaultOpacity(activeTexture));
                }
                setForegroundColor(null);
              }}
            >
              Reset texture style
            </Button>
          </div>
        ) : hasAdjustableGradient ? (
          <GradientAdjustmentPanel />
        ) : hasEffect && effectType === 'gradient' ? (
          <p className="text-xs text-muted-foreground">
            Preset gradient uses your palette background and accent colors on all slides.
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Choose a pattern, gradient, or texture. Each texture uses your palette with
            its own default opacity and color.
          </p>
        )}
      </div>
    </SidebarSection>
  );
}
