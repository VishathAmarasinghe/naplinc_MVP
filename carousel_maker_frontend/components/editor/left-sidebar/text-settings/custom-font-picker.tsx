'use client';

import { useEffect, useState } from 'react';
import { FontCombobox } from '@/components/editor/left-sidebar/text-settings/font-combobox';
import { fetchGoogleFontFamilies } from '@/lib/fonts/google-fonts-catalog';
import { useSlideFontStore } from '@/store/slide-font-store';

export function CustomFontPicker() {
  const headingFontFamily = useSlideFontStore((s) => s.headingFontFamily);
  const bodyFontFamily = useSlideFontStore((s) => s.bodyFontFamily);
  const setCustomFonts = useSlideFontStore((s) => s.setCustomFonts);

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
        label="Tagline & paragraph font"
        value={bodyFontFamily}
        options={families}
        onChange={(family) => setCustomFonts({ bodyFontFamily: family })}
      />
    </div>
  );
}
