"use client";

import { useMemo, useState } from "react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PaletteCard } from "./PaletteCard";
import type { InfographicPaletteVariantGroup } from "@/lib/api/color-presets";
import { DESIGN_CATEGORY_LABELS } from "@/lib/theme/designColors";
import {
  PICKER_DIALOG_CONTENT_CLASS,
  PICKER_DIALOG_GRID_CLASS,
} from "@/lib/theme/pickerDialogLayout";
import { cn } from "@/lib/utils";
import { useDesignThemeStore } from "@/stores/designThemeStore";

type ColorPaletteDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: InfographicPaletteVariantGroup[];
};

const ALL_CATEGORY = { key: "all", label: "All Palettes" };

export function ColorPaletteDialog({
  open,
  onOpenChange,
  groups,
}: ColorPaletteDialogProps) {
  const [activeCategory, setActiveCategory] = useState("all");
  const selectedPaletteId = useDesignThemeStore((s) => s.paletteId);
  const applyPalette = useDesignThemeStore((s) => s.applyPalette);

  const categories = useMemo(() => {
    const keys = groups.map((g) => g.key);
    return [
      ALL_CATEGORY,
      ...keys.map((key) => ({
        key,
        label: DESIGN_CATEGORY_LABELS[key] ?? key,
      })),
    ];
  }, [groups]);

  const palettes = useMemo(() => {
    const all = groups.flatMap((g) => g.palettes);
    if (activeCategory === "all") return all;
    return all.filter((p) => p.category === activeCategory);
  }, [groups, activeCategory]);

  function handleSelect(palette: (typeof palettes)[number]) {
    applyPalette(palette);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={PICKER_DIALOG_CONTENT_CLASS}>
        <DialogHeader>
          <DialogTitle>Select A Color Palette</DialogTitle>
        </DialogHeader>

        <DialogBody className="space-y-5">
          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">Categories</p>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setActiveCategory(cat.key)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                    activeCategory === cat.key
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border text-muted-foreground hover:border-primary/40 hover:bg-muted/50"
                  )}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {palettes.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground">
              No palettes in this category.
            </p>
          ) : (
            <div className={PICKER_DIALOG_GRID_CLASS}>
              {palettes.map((palette) => (
                <PaletteCard
                  key={palette.id}
                  palette={palette}
                  selected={palette.id === selectedPaletteId}
                  onSelect={() => handleSelect(palette)}
                />
              ))}
            </div>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
