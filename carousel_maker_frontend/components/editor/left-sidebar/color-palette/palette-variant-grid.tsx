'use client';

import { cn } from '@/lib/utils';
import type { CarouselPaletteVariantGroup } from '@/lib/api/color-palettes';
import { useSlideThemeStore } from '@/store/slide-theme-store';

interface PaletteVariantGridProps {
  groups: CarouselPaletteVariantGroup[];
}

export function PaletteVariantGrid({ groups }: PaletteVariantGridProps) {
  const selectedPaletteId = useSlideThemeStore((s) => s.paletteId);
  const applyPalette = useSlideThemeStore((s) => s.applyPalette);

  return (
    <div className="grid grid-cols-5 gap-2">
      {groups.map((group) => (
        <div key={group.key} className="space-y-1.5">
          <p className="text-center text-[9px] font-medium text-muted-foreground">
            {group.label}
          </p>
          {group.palettes.map((palette) => {
            const selected = palette.id === selectedPaletteId;
            return (
              <button
                key={palette.id}
                type="button"
                title={palette.slug}
                onClick={() => applyPalette(palette)}
                className={cn(
                  'flex w-full overflow-hidden border transition-shadow',
                  selected
                    ? 'border-primary ring-2 ring-primary/30'
                    : 'border-border hover:ring-2 hover:ring-primary/20'
                )}
                aria-label={`${group.label} palette`}
                aria-pressed={selected}
              >
                <span className="h-5 flex-1" style={{ backgroundColor: palette.background }} />
                <span className="h-5 flex-1" style={{ backgroundColor: palette.textColor }} />
                <span className="h-5 flex-1" style={{ backgroundColor: palette.accentColor }} />
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
