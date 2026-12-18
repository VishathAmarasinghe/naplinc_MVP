"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FontComboCard } from "./FontComboCard";
import {
  fetchFontCombos,
  type FontComboCategory,
  type InfographicFontCombo,
} from "@/lib/api/font-combos";
import {
  PICKER_CARD_SKELETON_CLASS,
  PICKER_DIALOG_CONTENT_CLASS,
  PICKER_DIALOG_GRID_CLASS,
} from "@/lib/theme/pickerDialogLayout";
import { cn } from "@/lib/utils";
import { useDesignFontStore } from "@/stores/designFontStore";

type FontComboDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function FontComboDialog({ open, onOpenChange }: FontComboDialogProps) {
  const [categories, setCategories] = useState<FontComboCategory[]>([]);
  const [combos, setCombos] = useState<InfographicFontCombo[]>([]);
  const [activeCategory, setActiveCategory] = useState("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedComboId = useDesignFontStore((s) => s.comboId);
  const applyCombo = useDesignFontStore((s) => s.applyCombo);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchFontCombos(activeCategory);
        if (cancelled) return;
        setCategories(data.categories);
        setCombos(data.combos);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load fonts");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [open, activeCategory]);

  function handleSelect(combo: InfographicFontCombo) {
    applyCombo(combo);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={PICKER_DIALOG_CONTENT_CLASS}>
        <DialogHeader>
          <DialogTitle>Select A Font Combination</DialogTitle>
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

          {loading ? (
            <div className={PICKER_DIALOG_GRID_CLASS}>
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className={PICKER_CARD_SKELETON_CLASS} />
              ))}
            </div>
          ) : null}

          {error ? (
            <p className="text-center text-sm text-destructive">{error}</p>
          ) : null}

          {!loading && !error ? (
            <div className={PICKER_DIALOG_GRID_CLASS}>
              {combos.map((combo) => (
                <FontComboCard
                  key={combo.id}
                  combo={combo}
                  selected={combo.id === selectedComboId}
                  onSelect={() => handleSelect(combo)}
                />
              ))}
            </div>
          ) : null}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
