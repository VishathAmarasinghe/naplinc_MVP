"use client";

import { CANVAS_PRESET_OPTIONS } from "@/lib/constants/canvas";
import type { CanvasPreset } from "@/types/infographic";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type AspectRatioPickerProps = {
  value: CanvasPreset;
  onChange: (preset: CanvasPreset) => void;
  disabled?: boolean;
};

export function AspectRatioPicker({
  value,
  onChange,
  disabled,
}: AspectRatioPickerProps) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-muted-foreground">Canvas</span>
      <div className="flex gap-1">
        {CANVAS_PRESET_OPTIONS.map((opt) => (
          <Button
            key={opt.value}
            type="button"
            size="sm"
            variant={value === opt.value ? "default" : "outline"}
            disabled={disabled}
            className={cn("flex-1 text-xs")}
            onClick={() => onChange(opt.value)}
          >
            {opt.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
