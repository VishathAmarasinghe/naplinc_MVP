'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { GradientStopEditor } from '@/components/editor/left-sidebar/background-effects/gradient-stop-editor';
import {
  DEFAULT_LINEAR_GRADIENT,
  DEFAULT_RADIAL_GRADIENT,
} from '@/lib/gradients/adjustable-gradient';
import { useSlideBackgroundStore } from '@/store/slide-background-store';

export function GradientAdjustmentPanel() {
  const [sliderKey, setSliderKey] = useState(0);
  const gradientKind = useSlideBackgroundStore((s) => s.gradientKind);
  const linearGradient = useSlideBackgroundStore((s) => s.linearGradient);
  const radialGradient = useSlideBackgroundStore((s) => s.radialGradient);
  const setLinearGradient = useSlideBackgroundStore((s) => s.setLinearGradient);
  const setRadialGradient = useSlideBackgroundStore((s) => s.setRadialGradient);

  if (gradientKind !== 'linear' && gradientKind !== 'radial') return null;

  return (
    <div className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-3">
      <p className="text-xs font-medium text-foreground">
        {gradientKind === 'linear' ? 'Linear gradient' : 'Radial gradient'}
      </p>

      {gradientKind === 'linear' ? (
        <GradientStopEditor
          key={`linear-${sliderKey}`}
          kind="linear"
          stops={linearGradient}
          sliderKey={sliderKey}
          angle={linearGradient.angle}
          onStopsChange={(patch) => setLinearGradient(patch)}
          onAngleChange={(angle) => setLinearGradient({ angle })}
        />
      ) : (
        <GradientStopEditor
          key={`radial-${sliderKey}`}
          kind="radial"
          stops={radialGradient}
          sliderKey={sliderKey}
          centerX={radialGradient.centerX}
          centerY={radialGradient.centerY}
          onStopsChange={(patch) => setRadialGradient(patch)}
          onCenterChange={(patch) => setRadialGradient(patch)}
        />
      )}

      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 w-full text-xs text-muted-foreground"
        onClick={() => {
          if (gradientKind === 'linear') {
            setLinearGradient({ ...DEFAULT_LINEAR_GRADIENT, angle: linearGradient.angle });
          } else {
            setRadialGradient({ ...DEFAULT_RADIAL_GRADIENT });
          }
          setSliderKey((k) => k + 1);
        }}
      >
        Reset gradient stops
      </Button>
    </div>
  );
}
