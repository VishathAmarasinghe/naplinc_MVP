'use client';

import { useEffect, useRef, useState } from 'react';
import { SketchColorPickerLazy } from '@/components/editor/left-sidebar/color-palette/sketch-color-picker-lazy';
import { normalizeHex } from '@/lib/theme/slide-colors';
import { useSlideThemeStore } from '@/store/slide-theme-store';
import { cn } from '@/lib/utils';

type ColorField = 'background' | 'textColor' | 'accentColor';

const FIELDS: ColorField[] = ['background', 'textColor', 'accentColor'];

const FIELD_LABELS: Record<ColorField, string> = {
  background: 'Background',
  textColor: 'Text Color',
  accentColor: 'Accent Color',
};

export function CustomColorFields() {
  const background = useSlideThemeStore((s) => s.background);
  const textColor = useSlideThemeStore((s) => s.textColor);
  const accentColor = useSlideThemeStore((s) => s.accentColor);
  const setCustomColors = useSlideThemeStore((s) => s.setCustomColors);

  const [activeField, setActiveField] = useState<ColorField | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!activeField) return;

    function handlePointerDown(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (rootRef.current?.contains(target)) return;
      setActiveField(null);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setActiveField(null);
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeField]);

  const values: Record<ColorField, string> = {
    background,
    textColor,
    accentColor,
  };

  function updateField(field: ColorField, raw: string) {
    setCustomColors({ [field]: normalizeHex(raw) });
  }

  return (
    <div ref={rootRef} className="space-y-4">
      <div className="relative flex items-center gap-3">
        <div className="h-px flex-1 bg-border" aria-hidden />
        <span className="shrink-0 text-xs text-muted-foreground">or pick your own colors</span>
        <div className="h-px flex-1 bg-border" aria-hidden />
      </div>

      <div className="grid grid-cols-3 gap-2">
        {FIELDS.map((field) => (
          <div key={field} className="min-w-0 space-y-2">
            <p className="text-center text-sm font-semibold leading-tight text-foreground">
              {FIELD_LABELS[field]}
            </p>
            <div
              className={cn(
                'flex w-full items-center gap-2 rounded-xl border border-border/80 bg-background px-2.5 py-2.5',
                activeField === field && 'ring-2 ring-primary/30'
              )}
            >
              <button
                type="button"
                className="size-5 shrink-0 rounded-full border border-border/60 transition-shadow hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                style={{ backgroundColor: values[field] }}
                aria-label={`Pick ${FIELD_LABELS[field]}`}
                aria-expanded={activeField === field}
                onClick={() =>
                  setActiveField((current) => (current === field ? null : field))
                }
              />
              <input
                type="text"
                value={values[field]}
                onChange={(e) => updateField(field, e.target.value)}
                onFocus={() => setActiveField(field)}
                className="min-w-0 flex-1 border-0 bg-transparent p-0 text-left text-sm text-foreground outline-none focus-visible:ring-0"
                spellCheck={false}
                aria-label={`${FIELD_LABELS[field]} hex`}
              />
            </div>
          </div>
        ))}
      </div>

      {activeField ? (
        <div className="overflow-hidden rounded-xl border border-border bg-background p-2">
          <SketchColorPickerLazy
            color={values[activeField]}
            onChange={(hex) => updateField(activeField, hex)}
          />
        </div>
      ) : null}
    </div>
  );
}
