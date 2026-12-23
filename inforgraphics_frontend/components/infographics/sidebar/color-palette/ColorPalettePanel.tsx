"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SidebarSection } from "../../layout/SidebarSection";
import { ColorPaletteDialog } from "./ColorPaletteDialog";
import { CustomColorFields } from "./CustomColorFields";
import {
  fetchColorPresets,
  type InfographicPaletteVariantGroup,
} from "@/lib/api/color-presets";
import { useDesignThemeStore } from "@/stores/designThemeStore";
import { useLayoutSessionStore } from "@/stores/layoutSessionStore";

export function ColorPalettePanel() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [groups, setGroups] = useState<InfographicPaletteVariantGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const applyPalette = useDesignThemeStore((s) => s.applyPalette);
  const paletteName = useDesignThemeStore((s) => s.paletteName);
  const isCustom = useDesignThemeStore((s) => s.isCustom);
  const paletteLabel = isCustom
    ? "Custom colors"
    : paletteName ?? "Select color palette";

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchColorPresets();
        if (cancelled) return;
        setGroups(data.variants);

        const first = data.variants.find((g) => g.palettes.length > 0)
          ?.palettes[0];
        const currentId = useDesignThemeStore.getState().paletteId;
        const hasLayoutPalette = Boolean(
          useLayoutSessionStore.getState().layoutDocument.meta.designSystem
            ?.colorPresetId
        );
        if (first && !currentId && !hasLayoutPalette) {
          applyPalette(first);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load palettes"
          );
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
      <Button
        variant="outline"
        className="h-auto w-full justify-between border-border py-2.5 text-left font-normal hover:border-primary/40 hover:bg-primary/5"
        size="sm"
        disabled={loading}
        onClick={() => setDialogOpen(true)}
      >
        <span className="truncate text-xs">{loading ? "Loading…" : paletteLabel}</span>
        <ChevronDown className="size-4 shrink-0 opacity-50" />
      </Button>

      {error ? (
        <p className="text-center text-xs text-destructive">{error}</p>
      ) : null}

      <ColorPaletteDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        groups={groups}
      />

      <CustomColorFields />
    </SidebarSection>
  );
}
