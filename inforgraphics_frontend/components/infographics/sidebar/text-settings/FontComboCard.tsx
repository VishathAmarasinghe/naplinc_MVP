"use client";

import type { InfographicFontCombo } from "@/lib/api/font-combos";
import { FontComboPreview } from "./FontComboPreview";
import { cn } from "@/lib/utils";

type FontComboCardProps = {
  combo: InfographicFontCombo;
  selected: boolean;
  onSelect: () => void;
};

export function FontComboCard({ combo, selected, onSelect }: FontComboCardProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="group flex w-full flex-col gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
    >
      <span className="text-center text-sm font-semibold text-foreground">
        {combo.label}
      </span>
      <FontComboPreview
        headingFontFamily={combo.headingFontFamily}
        headingFontWeight={combo.headingFontWeight}
        bodyFontFamily={combo.bodyFontFamily}
        bodyFontWeight={combo.bodyFontWeight}
        className={cn(
          "transition-shadow",
          selected
            ? "ring-2 ring-primary ring-offset-2 ring-offset-background"
            : "group-hover:shadow-md"
        )}
      />
    </button>
  );
}
