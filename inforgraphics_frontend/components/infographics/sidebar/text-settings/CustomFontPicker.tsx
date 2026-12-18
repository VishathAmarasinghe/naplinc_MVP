"use client";

import { useEffect, useState } from "react";
import { fetchGoogleFontFamilies } from "@/lib/fonts/google-fonts-catalog";
import { useDesignFontStore } from "@/stores/designFontStore";
import { FontCombobox } from "./FontCombobox";

export function CustomFontPicker() {
  const headingFontFamily = useDesignFontStore((s) => s.headingFontFamily);
  const bodyFontFamily = useDesignFontStore((s) => s.bodyFontFamily);
  const setCustomFonts = useDesignFontStore((s) => s.setCustomFonts);

  const [families, setFamilies] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    void fetchGoogleFontFamilies().then((list) => {
      if (!cancelled) setFamilies(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-3">
      <FontCombobox
        label="Title font"
        value={headingFontFamily}
        options={families}
        onChange={(family) => setCustomFonts({ headingFontFamily: family })}
      />
      <FontCombobox
        label="Body & label font"
        value={bodyFontFamily}
        options={families}
        onChange={(family) => setCustomFonts({ bodyFontFamily: family })}
      />
    </div>
  );
}
