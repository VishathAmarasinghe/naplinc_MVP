'use client';

import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AdjustableGradientCard,
  isLinearHorizontalSelected,
  isLinearVerticalSelected,
} from '@/components/editor/left-sidebar/background-effects/adjustable-gradient-card';
import { GradientCard } from '@/components/editor/left-sidebar/background-effects/gradient-card';
import { PatternCard } from '@/components/editor/left-sidebar/background-effects/pattern-card';
import { TextureCard } from '@/components/editor/left-sidebar/background-effects/texture-card';
import {
  DEFAULT_LINEAR_GRADIENT,
  DEFAULT_RADIAL_GRADIENT,
  LINEAR_HORIZONTAL_ANGLE,
  LINEAR_VERTICAL_ANGLE,
} from '@/lib/gradients/adjustable-gradient';
import { FEATURED_GRADIENTS, getGradientsByFamily } from '@/lib/gradients/catalog';
import {
  FEATURED_PATTERNS,
  OTHER_PATTERNS,
  SEAMLESS_PATTERNS,
} from '@/lib/patterns/catalog';
import { FEATURED_TEXTURES, OTHER_TEXTURES } from '@/lib/textures/catalog';
import { editorSegmentClass } from '@/lib/theme/editor-controls';
import { cn } from '@/lib/utils';
import { useSlideBackgroundStore } from '@/store/slide-background-store';

export type EffectTab = 'patterns' | 'gradients' | 'textures';

interface BackgroundEffectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTab?: EffectTab;
}

function EffectGrid({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4', className)}>
      {children}
    </div>
  );
}

export function BackgroundEffectDialog({
  open,
  onOpenChange,
  initialTab = 'patterns',
}: BackgroundEffectDialogProps) {
  const [tab, setTab] = useState<EffectTab>(initialTab);

  const effectType = useSlideBackgroundStore((s) => s.effectType);
  const patternId = useSlideBackgroundStore((s) => s.patternId);
  const textureId = useSlideBackgroundStore((s) => s.textureId);
  const gradientKind = useSlideBackgroundStore((s) => s.gradientKind);
  const gradientPresetId = useSlideBackgroundStore((s) => s.gradientPresetId);
  const linearGradient = useSlideBackgroundStore((s) => s.linearGradient);
  const applyPattern = useSlideBackgroundStore((s) => s.applyPattern);
  const applyTexture = useSlideBackgroundStore((s) => s.applyTexture);
  const applyLinearGradient = useSlideBackgroundStore((s) => s.applyLinearGradient);
  const applyRadialGradient = useSlideBackgroundStore((s) => s.applyRadialGradient);
  const applyGradientPreset = useSlideBackgroundStore((s) => s.applyGradientPreset);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  const conicGradients = getGradientsByFamily('conic').filter((g) => !g.featured);
  const specialGradients = getGradientsByFamily('special').filter((g) => !g.featured);

  function handlePatternSelect(id: string) {
    applyPattern(id);
    onOpenChange(false);
  }

  function handleTextureSelect(id: string) {
    applyTexture(id);
    onOpenChange(false);
  }

  function handleLinearSelect(orientation: 'vertical' | 'horizontal') {
    applyLinearGradient(orientation);
    onOpenChange(false);
  }

  function handleRadialSelect() {
    applyRadialGradient();
    onOpenChange(false);
  }

  function handlePresetSelect(id: string) {
    applyGradientPreset(id);
    onOpenChange(false);
  }

  const verticalLinearSettings = {
    ...DEFAULT_LINEAR_GRADIENT,
    angle: LINEAR_VERTICAL_ANGLE,
  };
  const horizontalLinearSettings = {
    ...DEFAULT_LINEAR_GRADIENT,
    angle: LINEAR_HORIZONTAL_ANGLE,
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[min(92vh,900px)] max-w-[min(100vw-2rem,1100px)]">
        <DialogHeader>
          <DialogTitle>Background Effects</DialogTitle>
        </DialogHeader>

        <DialogBody className="space-y-5">
          <div className="flex rounded-lg border border-border p-0.5">
            <button
              type="button"
              onClick={() => setTab('patterns')}
              className={editorSegmentClass(tab === 'patterns', 'flex-1 rounded-md px-3 py-2 text-xs font-medium')}
            >
              Patterns
            </button>
            <button
              type="button"
              onClick={() => setTab('gradients')}
              className={editorSegmentClass(tab === 'gradients', 'flex-1 rounded-md px-3 py-2 text-xs font-medium')}
            >
              Gradients
            </button>
            <button
              type="button"
              onClick={() => setTab('textures')}
              className={editorSegmentClass(tab === 'textures', 'flex-1 rounded-md px-3 py-2 text-xs font-medium')}
            >
              Textures
            </button>
          </div>

          {tab === 'patterns' ? (
            <div className="space-y-8">
              <section className="space-y-4">
                <p className="text-sm font-medium text-foreground">
                  Recommended for LinkedIn
                </p>
                <EffectGrid>
                  {FEATURED_PATTERNS.map((pattern) => (
                    <PatternCard
                      key={pattern.id}
                      pattern={pattern}
                      selected={effectType === 'pattern' && patternId === pattern.id}
                      onSelect={() => handlePatternSelect(pattern.id)}
                    />
                  ))}
                </EffectGrid>
              </section>

              {SEAMLESS_PATTERNS.length > 0 ? (
                <section className="space-y-4">
                  <p className="text-sm font-medium text-foreground">Seamless patterns</p>
                  <p className="text-xs text-muted-foreground">
                    CSS tile patterns from the seamless carousel library. Uses your background
                    and text colors.
                  </p>
                  <EffectGrid>
                    {SEAMLESS_PATTERNS.map((pattern) => (
                      <PatternCard
                        key={pattern.id}
                        pattern={pattern}
                        selected={effectType === 'pattern' && patternId === pattern.id}
                        onSelect={() => handlePatternSelect(pattern.id)}
                      />
                    ))}
                  </EffectGrid>
                </section>
              ) : null}

              <section className="space-y-4">
                <p className="text-sm font-medium text-foreground">All patterns</p>
                <EffectGrid>
                  {OTHER_PATTERNS.map((pattern) => (
                    <PatternCard
                      key={pattern.id}
                      pattern={pattern}
                      selected={effectType === 'pattern' && patternId === pattern.id}
                      onSelect={() => handlePatternSelect(pattern.id)}
                    />
                  ))}
                </EffectGrid>
              </section>
            </div>
          ) : tab === 'textures' ? (
            <div className="space-y-8">
              <section className="space-y-4">
                <p className="text-sm font-medium text-foreground">
                  Recommended for LinkedIn
                </p>
                <p className="text-xs text-muted-foreground">
                  Textures layer over your palette background color on all slides.
                </p>
                <EffectGrid>
                  {FEATURED_TEXTURES.map((texture) => (
                    <TextureCard
                      key={texture.id}
                      texture={texture}
                      selected={effectType === 'texture' && textureId === texture.id}
                      onSelect={() => handleTextureSelect(texture.id)}
                    />
                  ))}
                </EffectGrid>
              </section>

              <section className="space-y-4">
                <p className="text-sm font-medium text-foreground">All textures</p>
                <EffectGrid>
                  {OTHER_TEXTURES.map((texture) => (
                    <TextureCard
                      key={texture.id}
                      texture={texture}
                      selected={effectType === 'texture' && textureId === texture.id}
                      onSelect={() => handleTextureSelect(texture.id)}
                    />
                  ))}
                </EffectGrid>
              </section>
            </div>
          ) : (
            <div className="space-y-8">
              <section className="space-y-4">
                <p className="text-sm font-medium text-foreground">Linear gradients</p>
                <p className="text-xs text-muted-foreground">
                  Two-color gradients using your palette. Adjust rotation and color stops in the
                  sidebar after applying.
                </p>
                <EffectGrid>
                  <AdjustableGradientCard
                    name="Vertical"
                    kind="linear"
                    settings={verticalLinearSettings}
                    selected={
                      effectType === 'gradient' &&
                      isLinearVerticalSelected(gradientKind, linearGradient)
                    }
                    onSelect={() => handleLinearSelect('vertical')}
                  />
                  <AdjustableGradientCard
                    name="Horizontal"
                    kind="linear"
                    settings={horizontalLinearSettings}
                    selected={
                      effectType === 'gradient' &&
                      isLinearHorizontalSelected(gradientKind, linearGradient)
                    }
                    onSelect={() => handleLinearSelect('horizontal')}
                  />
                </EffectGrid>
              </section>

              <section className="space-y-4">
                <p className="text-sm font-medium text-foreground">Radial gradient</p>
                <p className="text-xs text-muted-foreground">
                  Background to accent from the center. Adjust position and stops in the sidebar.
                </p>
                <EffectGrid className="sm:grid-cols-2 md:grid-cols-3">
                  <AdjustableGradientCard
                    name="Radial"
                    kind="radial"
                    settings={DEFAULT_RADIAL_GRADIENT}
                    selected={effectType === 'gradient' && gradientKind === 'radial'}
                    onSelect={handleRadialSelect}
                  />
                </EffectGrid>
              </section>

              {FEATURED_GRADIENTS.length > 0 ? (
                <section className="space-y-4">
                  <p className="text-sm font-medium text-foreground">
                    Recommended for LinkedIn
                  </p>
                  <EffectGrid>
                    {FEATURED_GRADIENTS.map((gradient) => (
                      <GradientCard
                        key={gradient.id}
                        gradient={gradient}
                        selected={
                          effectType === 'gradient' &&
                          gradientKind === 'preset' &&
                          gradientPresetId === gradient.id
                        }
                        onSelect={() => handlePresetSelect(gradient.id)}
                      />
                    ))}
                  </EffectGrid>
                </section>
              ) : null}

              {conicGradients.length > 0 ? (
                <section className="space-y-4">
                  <p className="text-sm font-medium text-foreground">Conic gradients</p>
                  <EffectGrid>
                    {conicGradients.map((gradient) => (
                      <GradientCard
                        key={gradient.id}
                        gradient={gradient}
                        selected={
                          effectType === 'gradient' &&
                          gradientKind === 'preset' &&
                          gradientPresetId === gradient.id
                        }
                        onSelect={() => handlePresetSelect(gradient.id)}
                      />
                    ))}
                  </EffectGrid>
                </section>
              ) : null}

              {specialGradients.length > 0 ? (
                <section className="space-y-4">
                  <p className="text-sm font-medium text-foreground">
                    Special UI (overlays & fades)
                  </p>
                  <EffectGrid>
                    {specialGradients.map((gradient) => (
                      <GradientCard
                        key={gradient.id}
                        gradient={gradient}
                        selected={
                          effectType === 'gradient' &&
                          gradientKind === 'preset' &&
                          gradientPresetId === gradient.id
                        }
                        onSelect={() => handlePresetSelect(gradient.id)}
                      />
                    ))}
                  </EffectGrid>
                </section>
              ) : null}
            </div>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
