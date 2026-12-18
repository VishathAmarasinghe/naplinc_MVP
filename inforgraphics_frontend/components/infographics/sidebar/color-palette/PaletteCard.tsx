"use client";

import type { ColorPresetRecord } from "@/lib/theme/designColors";
import { PICKER_CARD_PREVIEW_CLASS } from "@/lib/theme/pickerDialogLayout";
import { cn } from "@/lib/utils";

type PaletteCardProps = {
  palette: ColorPresetRecord;
  selected: boolean;
  onSelect: () => void;
};

export function PaletteCard({ palette, selected, onSelect }: PaletteCardProps) {
  const { colors } = palette;

  return (
    <button
      type="button"
      onClick={onSelect}
      className="group flex w-full flex-col gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
    >
      <span className="text-center text-sm font-semibold text-foreground">
        {palette.name}
      </span>
      <div
        className={cn(
          PICKER_CARD_PREVIEW_CLASS,
          "flex flex-col transition-shadow",
          selected
            ? "ring-2 ring-primary ring-offset-2 ring-offset-background"
            : "group-hover:shadow-md"
        )}
        style={{ backgroundColor: colors.background }}
      >
        <div className="flex flex-1 flex-col justify-center gap-3 px-6 py-6">
          <p
            className="text-xl font-bold leading-tight sm:text-2xl"
            style={{ color: colors.textPrimary }}
          >
            Headline text
          </p>
          <p
            className="text-base leading-snug"
            style={{ color: colors.textSecondary }}
          >
            Supporting body copy
          </p>
        </div>
        <div className="flex h-12 shrink-0 border-t border-black/5">
          <span className="flex-1" style={{ backgroundColor: colors.primary }} />
          <span className="flex-1" style={{ backgroundColor: colors.accent }} />
          <span className="flex-1" style={{ backgroundColor: colors.surface }} />
          <span
            className="flex-1 border-l border-black/5"
            style={{ backgroundColor: colors.border }}
          />
        </div>
      </div>
      <div className="flex justify-center gap-2">
        {colors.chart.slice(0, 5).map((color, i) => (
          <span
            key={`${palette.id}-chart-${i}`}
            className="size-4 rounded-full border border-border/40"
            style={{ backgroundColor: color }}
            aria-hidden
          />
        ))}
      </div>
    </button>
  );
}
