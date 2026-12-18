'use client';

import { Circle, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { IconToggleRow } from '@/components/editor/left-sidebar/counter-corners/icon-toggle-row';
import {
  COUNTER_BORDER_RADIUS_MAX,
  CORNER_BORDER_RADIUS_MAX,
  type ChromeFill,
  type CornerElementStyle,
  type CounterShape,
} from '@/lib/editor/slide-chrome';
import { editorToolClass } from '@/lib/theme/editor-controls';
import { cn } from '@/lib/utils';

function FillIcon({ fill, className }: { fill: ChromeFill; className?: string }) {
  return (
    <Square
      className={cn('size-4', className)}
      fill={fill === 'filled' ? 'currentColor' : 'none'}
      strokeWidth={fill === 'outline' ? 2 : 1.5}
    />
  );
}

function FillToggleRow({
  value,
  onChange,
}: {
  value: ChromeFill;
  onChange: (value: ChromeFill) => void;
}) {
  return (
    <div className="flex gap-1">
      {(['filled', 'outline'] as const).map((option) => {
        const active = value === option;
        const label = option === 'filled' ? 'Filled' : 'Outline';
        return (
          <Button
            key={option}
            type="button"
            variant="outline"
            size="sm"
            className={cn('flex-1 shadow-none', editorToolClass(active))}
            aria-label={label}
            aria-pressed={active}
            onClick={() => onChange(option)}
          >
            <FillIcon fill={option} />
          </Button>
        );
      })}
    </div>
  );
}

function RadiusSlider({
  id,
  label,
  value,
  max,
  onChange,
  disabled,
}: {
  id: string;
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className={cn('space-y-2', disabled && 'pointer-events-none opacity-40')}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium text-foreground">
          {label}
        </label>
        <span className="text-xs tabular-nums text-muted-foreground">{value}px</span>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={max}
        step={1}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-full cursor-pointer accent-primary"
      />
    </div>
  );
}

const COUNTER_SHAPE_OPTIONS = [
  { value: 'rectangle' as const, label: 'Rectangle', icon: Square },
  { value: 'circle' as const, label: 'Circle', icon: Circle },
];

export function CounterStyleControls({
  shape,
  fill,
  borderRadius,
  onShapeChange,
  onFillChange,
  onBorderRadiusChange,
}: {
  shape: CounterShape;
  fill: ChromeFill;
  borderRadius: number;
  onShapeChange: (shape: CounterShape) => void;
  onFillChange: (fill: ChromeFill) => void;
  onBorderRadiusChange: (radius: number) => void;
}) {
  return (
    <div className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-3">
      <div className="space-y-2">
        <p className="text-[10px] font-medium text-muted-foreground">Shape</p>
        <IconToggleRow options={COUNTER_SHAPE_OPTIONS} value={shape} onChange={onShapeChange} />
      </div>

      <div className="space-y-2">
        <p className="text-[10px] font-medium text-muted-foreground">Style</p>
        <FillToggleRow value={fill} onChange={onFillChange} />
      </div>

      <RadiusSlider
        id="counter-border-radius"
        label="Border radius"
        value={borderRadius}
        max={COUNTER_BORDER_RADIUS_MAX}
        disabled={shape === 'circle'}
        onChange={onBorderRadiusChange}
      />
    </div>
  );
}

export function CornerStyleControls({
  style,
  onChange,
}: {
  style: CornerElementStyle;
  onChange: (patch: Partial<CornerElementStyle>) => void;
}) {
  return (
    <div className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-foreground">Corner element</p>
        <Switch
          checked={style.enabled}
          onCheckedChange={(enabled) => onChange({ enabled })}
          aria-label="Show corner element on intro slides"
        />
      </div>

      <div className={cn('space-y-3', !style.enabled && 'pointer-events-none opacity-40')}>
        <div className="space-y-2">
          <p className="text-[10px] font-medium text-muted-foreground">Style</p>
          <FillToggleRow value={style.fill} onChange={(fill) => onChange({ fill })} />
        </div>

        <RadiusSlider
          id="corner-border-radius"
          label="Border radius"
          value={style.borderRadius}
          max={CORNER_BORDER_RADIUS_MAX}
          onChange={(borderRadius) => onChange({ borderRadius })}
        />
      </div>
    </div>
  );
}
