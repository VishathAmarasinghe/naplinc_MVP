"use client";

import { cn } from "@/lib/utils";

type SliderControlProps = {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
  disabled?: boolean;
};

export function SliderControl({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  unit = "px",
  onChange,
  disabled,
}: SliderControlProps) {
  return (
    <div className={cn("space-y-2", disabled && "pointer-events-none opacity-40")}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium text-foreground">
          {label}
        </label>
        <span className="text-xs tabular-nums text-muted-foreground">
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
        className="h-1.5 w-full cursor-pointer accent-primary"
      />
    </div>
  );
}
