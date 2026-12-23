"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SidebarSection } from "../../layout/SidebarSection";
import { CustomFontPicker } from "./CustomFontPicker";
import { FontComboDialog } from "./FontComboDialog";
import { fetchFontCombos } from "@/lib/api/font-combos";
import { cn } from "@/lib/utils";
import { useDesignFontStore } from "@/stores/designFontStore";
import { useLayoutSessionStore } from "@/stores/layoutSessionStore";

function ModeToggle({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex-1 rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors",
        active
          ? "bg-primary text-primary-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground"
      )}
    >
      {label}
    </button>
  );
}

export function TextSettingsPanel() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const mode = useDesignFontStore((s) => s.mode);
  const setMode = useDesignFontStore((s) => s.setMode);
  const applyCombo = useDesignFontStore((s) => s.applyCombo);
  const headingFontFamily = useDesignFontStore((s) => s.headingFontFamily);
  const bodyFontFamily = useDesignFontStore((s) => s.bodyFontFamily);

  const fontLabel = `${headingFontFamily} + ${bodyFontFamily}`;

  useEffect(() => {
    let cancelled = false;
    void fetchFontCombos("all").then((data) => {
      if (cancelled) return;
      const currentId = useDesignFontStore.getState().comboId;
      const hasLayoutFonts = Boolean(
        useLayoutSessionStore.getState().layoutDocument.meta.designSystem?.fontComboId
      );
      if (!currentId && !hasLayoutFonts && data.combos[0]) {
        applyCombo(data.combos[0]);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [applyCombo]);

  return (
    <SidebarSection title="TEXT SETTINGS">
      <div className="flex rounded-lg border border-border p-0.5">
        <ModeToggle
          active={mode === "combo"}
          label="Built-in combos"
          onClick={() => setMode("combo")}
        />
        <ModeToggle
          active={mode === "custom"}
          label="Custom fonts"
          onClick={() => setMode("custom")}
        />
      </div>

      {mode === "combo" ? (
        <>
          <Button
            variant="outline"
            className="h-auto w-full justify-between border-border py-2.5 text-left font-normal hover:border-primary/40 hover:bg-primary/5"
            size="sm"
            onClick={() => setDialogOpen(true)}
          >
            <span className="truncate text-xs">{fontLabel}</span>
            <ChevronDown className="size-4 shrink-0 opacity-50" />
          </Button>
          <FontComboDialog open={dialogOpen} onOpenChange={setDialogOpen} />
        </>
      ) : (
        <CustomFontPicker />
      )}

      <p className="text-[10px] leading-relaxed text-muted-foreground">
        Title and stat text use the heading font. Body, labels, and captions use
        the body font. Fonts load from Google Fonts.
      </p>
    </SidebarSection>
  );
}
