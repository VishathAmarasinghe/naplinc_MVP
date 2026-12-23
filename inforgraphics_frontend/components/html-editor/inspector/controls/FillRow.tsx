"use client";

import { RotateCcw } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  parseColor,
  parseColorForPicker,
} from "@/lib/htmlCanvas/inspector/styleParsers";
import type { StyleOrigin } from "@/lib/htmlCanvas/inspector/types";
import { OriginHint } from "./OriginHint";
import { InspectorSlider } from "./InspectorSlider";

type FillRowProps = {
  label: string;
  computed: string;
  origin: StyleOrigin;
  onChange: (hex: string, opacity: number) => void;
  onReset: () => void;
  /** When computed color is transparent, show this in the picker instead. */
  pickerFallbackHex?: string;
  /** Treat 0% opacity as this minimum when applying (e.g. highlights). */
  minApplyOpacity?: number;
};

export function FillRow({
  label,
  computed,
  origin,
  onChange,
  onReset,
  pickerFallbackHex,
  minApplyOpacity = 0,
}: FillRowProps) {
  const { hex, opacity } = pickerFallbackHex
    ? parseColorForPicker(computed, pickerFallbackHex)
    : parseColor(computed);
  const sliderId = `fill-opacity-${label.replace(/\s+/g, "-").toLowerCase()}`;

  const handleChange = (nextHex: string, nextOpacity: number) => {
    const effectiveOpacity =
      minApplyOpacity > 0 && nextOpacity <= 0 ? minApplyOpacity : nextOpacity;
    onChange(nextHex, effectiveOpacity);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-medium text-muted-foreground">{label}</span>
        <OriginHint origin={origin} />
      </div>

      <div className="flex items-center gap-1.5">
        <input
          type="color"
          value={hex}
          onChange={(e) => handleChange(e.target.value, opacity)}
          className="size-8 shrink-0 cursor-pointer rounded-md border border-border bg-transparent p-0.5"
          aria-label={`${label} color`}
        />
        <Input
          value={hex}
          onChange={(e) => handleChange(e.target.value, opacity)}
          className="h-8 min-w-0 flex-1 font-mono text-[11px]"
          spellCheck={false}
        />
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-8 w-8 shrink-0"
          onClick={onReset}
          aria-label={`Reset ${label}`}
        >
          <RotateCcw className="h-3 w-3" />
        </Button>
      </div>

      <InspectorSlider
        id={sliderId}
        label="Opacity"
        value={opacity}
        min={0}
        max={100}
        unit="%"
        onChange={(n) => handleChange(hex, n)}
      />
    </div>
  );
}
