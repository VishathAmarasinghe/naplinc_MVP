"use client";

import type { ReactNode } from "react";
import { Input } from "@/components/ui/input";

type NumberFieldProps = {
  label: string;
  value: number | string;
  unit?: string;
  step?: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
  icon?: ReactNode;
};

export function NumberField({
  label,
  value,
  unit,
  step = 1,
  min,
  max,
  onChange,
  icon,
}: NumberFieldProps) {
  return (
    <div className="min-w-0 flex-1 space-y-1">
      <label className="flex items-center gap-1 text-[10px] font-medium text-muted-foreground">
        {icon}
        {label}
      </label>
      <div className="flex items-center gap-1">
        <Input
          type="number"
          value={value}
          step={step}
          min={min}
          max={max}
          onChange={(e) => onChange(Number(e.target.value))}
          className="h-8 text-xs tabular-nums"
        />
        {unit ? (
          <span className="shrink-0 text-[10px] text-muted-foreground">{unit}</span>
        ) : null}
      </div>
    </div>
  );
}
