'use client';

import { useCallback, useMemo } from 'react';
import { RangeSlider } from 'react-double-range-slider';
import 'react-double-range-slider/dist/cjs/index.css';
import {
  buildAdjustableGradientCss,
  clampStop,
  type AdjustableGradientKind,
  type GradientColorStops,
} from '@/lib/gradients/adjustable-gradient';
import { useSlideThemeStore } from '@/store/slide-theme-store';
import './gradient-stop-slider.css';

/** 0–100 integer steps for gradient stop positions. */
const GRADIENT_STOP_RANGE = { min: 0, max: 100 } as const;

interface GradientStopEditorProps {
  kind: AdjustableGradientKind;
  stops: GradientColorStops;
  onStopsChange: (patch: Partial<GradientColorStops>) => void;
  /** Remount slider when stops are reset externally. */
  sliderKey?: number;
  angle?: number;
  onAngleChange?: (angle: number) => void;
  centerX?: number;
  centerY?: number;
  onCenterChange?: (patch: { centerX?: number; centerY?: number }) => void;
}

export function GradientStopEditor({
  kind,
  stops,
  onStopsChange,
  sliderKey = 0,
  angle,
  onAngleChange,
  centerX,
  centerY,
  onCenterChange,
}: GradientStopEditorProps) {
  const background = useSlideThemeStore((s) => s.background);
  const accentColor = useSlideThemeStore((s) => s.accentColor);

  const previewCss =
    kind === 'linear' && angle !== undefined
      ? buildAdjustableGradientCss('linear', { ...stops, angle }, background, accentColor)
      : kind === 'radial' && centerX !== undefined && centerY !== undefined
        ? buildAdjustableGradientCss(
            'radial',
            { ...stops, centerX, centerY },
            background,
            accentColor
          )
        : undefined;

  const handleStopsChange = useCallback(
    (output: { min: string; max: string }) => {
      onStopsChange({
        bgStop: clampStop(Number(output.min)),
        accentStop: clampStop(Number(output.max)),
      });
    },
    [onStopsChange]
  );

  const formatStop = useCallback((value: number | string) => `${value}%`, []);

  const sliderStyle = useMemo(
    () =>
      ({
        '--gradient-bg': background,
        '--gradient-accent': accentColor,
        '--gradient-preview': previewCss ?? background,
      }) as React.CSSProperties,
    [background, accentColor, previewCss]
  );

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div
          className="h-9 w-full overflow-hidden rounded-lg border border-border shadow-inner"
          style={{ background: previewCss }}
          aria-hidden
        />

        <div
          className="gradient-stop-slider"
          style={sliderStyle}
        >
          <RangeSlider
            key={sliderKey}
            value={GRADIENT_STOP_RANGE}
            from={stops.bgStop}
            to={stops.accentStop}
            hasSteps
            tooltipVisibility="always"
            tooltipPosition="under"
            formatter={formatStop}
            onChange={handleStopsChange}
          />
        </div>

        <div className="flex justify-between px-0.5 text-[10px] font-medium text-muted-foreground">
          <span>Background</span>
          <span>Accent</span>
        </div>
      </div>

      {kind === 'linear' && angle !== undefined && onAngleChange ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="gradient-rotation" className="text-xs font-medium text-foreground">
              Rotation
            </label>
            <span className="text-xs tabular-nums text-muted-foreground">{angle}°</span>
          </div>
          <input
            id="gradient-rotation"
            type="range"
            min={0}
            max={360}
            step={1}
            value={angle}
            onChange={(e) => onAngleChange(Number(e.target.value))}
            className="h-1.5 w-full cursor-pointer accent-primary"
          />
        </div>
      ) : null}

      {kind === 'radial' && centerX !== undefined && centerY !== undefined && onCenterChange ? (
        <div className="space-y-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="radial-x" className="text-xs font-medium text-foreground">
                Position X
              </label>
              <span className="text-xs tabular-nums text-muted-foreground">{centerX}%</span>
            </div>
            <input
              id="radial-x"
              type="range"
              min={0}
              max={100}
              step={1}
              value={centerX}
              onChange={(e) => onCenterChange({ centerX: Number(e.target.value) })}
              className="h-1.5 w-full cursor-pointer accent-primary"
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="radial-y" className="text-xs font-medium text-foreground">
                Position Y
              </label>
              <span className="text-xs tabular-nums text-muted-foreground">{centerY}%</span>
            </div>
            <input
              id="radial-y"
              type="range"
              min={0}
              max={100}
              step={1}
              value={centerY}
              onChange={(e) => onCenterChange({ centerY: Number(e.target.value) })}
              className="h-1.5 w-full cursor-pointer accent-primary"
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
