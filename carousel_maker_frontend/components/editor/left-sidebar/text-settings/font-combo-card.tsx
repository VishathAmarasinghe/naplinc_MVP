'use client';

import { useEffect } from 'react';
import type { CarouselFontCombo } from '@/lib/api/font-combos';
import { loadGoogleFonts } from '@/lib/fonts/google-fonts';
import { FontComboSlidePreview } from '@/components/editor/left-sidebar/text-settings/font-combo-slide-preview';
import { cn } from '@/lib/utils';

interface FontComboCardProps {
  combo: CarouselFontCombo;
  selected: boolean;
  onSelect: () => void;
}

export function FontComboCard({ combo, selected, onSelect }: FontComboCardProps) {
  useEffect(() => {
    loadGoogleFonts(
      [
        { family: combo.headingFontFamily, weight: combo.headingFontWeight },
        { family: combo.bodyFontFamily, weight: combo.bodyFontWeight },
      ],
      `carousel-font-preview-${combo.slug}`
    );
  }, [combo]);

  return (
    <button
      type="button"
      onClick={onSelect}
      className="group flex w-full flex-col gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
    >
      <span className="text-center text-xs font-medium text-foreground">{combo.label}</span>
      <FontComboSlidePreview
        headingFontFamily={combo.headingFontFamily}
        headingFontWeight={combo.headingFontWeight}
        bodyFontFamily={combo.bodyFontFamily}
        bodyFontWeight={combo.bodyFontWeight}
        className={cn(
          'rounded-lg border border-border/60 shadow-sm transition-shadow',
          selected ? 'ring-2 ring-primary/50' : 'group-hover:shadow-md'
        )}
      />
    </button>
  );
}
