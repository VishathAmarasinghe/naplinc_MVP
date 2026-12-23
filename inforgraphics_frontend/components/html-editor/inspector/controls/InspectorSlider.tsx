"use client";

import { cn } from "@/lib/utils";

type InspectorSliderProps = {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
  disabled?: boolean;
  className?: string;
};

export function InspectorSlider({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  onChange,
  disabled,
  className,
}: InspectorSliderProps) {
  return (
    <div className={cn("space-y-1", disabled && "pointer-events-none opacity-40", className)}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[10px] font-medium text-muted-foreground">
          {label}
        </label>
        <span className="text-[10px] tabular-nums text-muted-foreground">
          {value}
          {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1 w-full cursor-pointer accent-primary"
      />
    </div>
  );
}
