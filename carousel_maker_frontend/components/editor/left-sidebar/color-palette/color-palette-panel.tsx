'use client';

import { useEffect, useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { SidebarSection } from '@/components/editor/left-sidebar/sidebar-section';
import { CustomColorFields } from '@/components/editor/left-sidebar/color-palette/custom-color-fields';
import { PaletteVariantGrid } from '@/components/editor/left-sidebar/color-palette/palette-variant-grid';
import {
  fetchColorPalettes,
  type CarouselPaletteVariantGroup,
} from '@/lib/api/color-palettes';
import { useSlideThemeStore } from '@/store/slide-theme-store';

export function ColorPalettePanel() {
  const [groups, setGroups] = useState<CarouselPaletteVariantGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const applyPalette = useSlideThemeStore((s) => s.applyPalette);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchColorPalettes();
        if (cancelled) return;
        setGroups(data.variants);

        const first = data.variants.find((g) => g.palettes.length > 0)?.palettes[0];
        const currentId = useSlideThemeStore.getState().paletteId;
        if (first && !currentId) {
          applyPalette(first);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load palettes');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [applyPalette]);

  return (
    <SidebarSection title="COLOR PALETTE">
      {loading ? (
        <div className="grid grid-cols-5 gap-2">
          {Array.from({ length: 15 }).map((_, i) => (
            <Skeleton key={i} className="h-5 w-full" />
          ))}
        </div>
      ) : null}

      {error ? (
        <p className="text-center text-xs text-destructive">{error}</p>
      ) : null}

      {!loading && !error && groups.length > 0 ? (
        <PaletteVariantGrid groups={groups} />
      ) : null}

      <CustomColorFields />

      <label className="flex items-center gap-2 text-xs text-foreground">
        <Checkbox id="alternate-colors" />
        Alternate Colors Between Slides
      </label>
    </SidebarSection>
  );
}
