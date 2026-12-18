"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { normalizeHex } from "@/lib/theme/designColors";
import { useDesignThemeStore } from "@/stores/designThemeStore";
import { cn } from "@/lib/utils";

type ColorField = "background" | "textPrimary" | "primary";

const FIELDS: ColorField[] = ["background", "textPrimary", "primary"];

const FIELD_LABELS: Record<ColorField, string> = {
  background: "Background",
  textPrimary: "Text Color",
  primary: "Accent Color",
};

export function CustomColorFields() {
  const tokens = useDesignThemeStore((s) => s.tokens);
  const setCustomColors = useDesignThemeStore((s) => s.setCustomColors);
  const [activeField, setActiveField] = useState<ColorField | null>(null);

  const values: Record<ColorField, string> = {
    background: tokens.background,
    textPrimary: tokens.textPrimary,
    primary: tokens.primary,
  };

  function updateField(field: ColorField, raw: string) {
    setCustomColors({ [field]: normalizeHex(raw) });
  }

  return (
    <div className="space-y-4">
      <div className="relative flex items-center gap-3">
        <div className="h-px flex-1 bg-border" aria-hidden />
        <span className="shrink-0 text-xs text-muted-foreground">
          or pick your own colors
        </span>
        <div className="h-px flex-1 bg-border" aria-hidden />
      </div>

      <div className="grid grid-cols-3 gap-2">
        {FIELDS.map((field) => (
          <div key={field} className="min-w-0 space-y-2">
            <p className="text-center text-xs font-semibold leading-tight text-foreground">
              {FIELD_LABELS[field]}
            </p>
            <div
              className={cn(
                "flex w-full items-center gap-2 rounded-xl border border-border/80 bg-background px-2.5 py-2.5",
                activeField === field && "ring-2 ring-primary/30"
              )}
            >
              <input
                type="color"
                value={values[field]}
                onChange={(e) => updateField(field, e.target.value)}
                onFocus={() => setActiveField(field)}
                className="size-5 shrink-0 cursor-pointer rounded-full border border-border/60 p-0"
                aria-label={`Pick ${FIELD_LABELS[field]}`}
              />
              <Input
                value={values[field]}
                onChange={(e) => updateField(field, e.target.value)}
                onFocus={() => setActiveField(field)}
                className="h-7 min-w-0 flex-1 border-0 bg-transparent p-0 font-mono text-xs shadow-none focus-visible:ring-0"
                spellCheck={false}
                aria-label={`${FIELD_LABELS[field]} hex`}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
