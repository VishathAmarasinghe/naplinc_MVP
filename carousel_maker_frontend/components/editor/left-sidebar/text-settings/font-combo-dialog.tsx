'use client';

import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { FontComboCard } from '@/components/editor/left-sidebar/text-settings/font-combo-card';
import {
  fetchFontCombos,
  type CarouselFontCombo,
  type FontComboCategory,
} from '@/lib/api/font-combos';
import { cn } from '@/lib/utils';
import { useSlideFontStore } from '@/store/slide-font-store';

interface FontComboDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function FontComboDialog({ open, onOpenChange }: FontComboDialogProps) {
  const [categories, setCategories] = useState<FontComboCategory[]>([]);
  const [combos, setCombos] = useState<CarouselFontCombo[]>([]);
  const [activeCategory, setActiveCategory] = useState('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedComboId = useSlideFontStore((s) => s.comboId);
  const applyCombo = useSlideFontStore((s) => s.applyCombo);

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
          setError(err instanceof Error ? err.message : 'Failed to load fonts');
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

  function handleSelect(combo: CarouselFontCombo) {
    applyCombo(combo);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[min(90vh,820px)]">
        <DialogHeader>
          <DialogTitle>Select A Font Combination</DialogTitle>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">Categories</p>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setActiveCategory(cat.key)}
                  className={cn(
                    'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                    activeCategory === cat.key
                      ? 'bg-primary/15 text-primary'
                      : 'text-primary/80 hover:bg-primary/10'
                  )}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="aspect-[4/5] w-full rounded-lg" />
              ))}
            </div>
          ) : null}

          {error ? <p className="text-center text-sm text-destructive">{error}</p> : null}

          {!loading && !error ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {combos.map((combo) => (
                <FontComboCard
                  key={combo.id}
                  combo={combo}
                  selected={selectedComboId === combo.id}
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
