'use client';

import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { SidebarSection } from '@/components/editor/left-sidebar/sidebar-section';
import { CustomFontPicker } from '@/components/editor/left-sidebar/text-settings/custom-font-picker';
import { FontComboDialog } from '@/components/editor/left-sidebar/text-settings/font-combo-dialog';
import { TextAlignmentControls } from '@/components/editor/left-sidebar/text-settings/text-alignment-controls';
import { TextSizeControls } from '@/components/editor/left-sidebar/text-settings/text-size-controls';
import { fetchFontCombos } from '@/lib/api/font-combos';
import { editorSegmentClass } from '@/lib/theme/editor-controls';
import { cn } from '@/lib/utils';
import { useSlideFontStore } from '@/store/slide-font-store';
import { useSlideTypographyStore } from '@/store/slide-typography-store';

export function TextSettingsPanel() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const mode = useSlideFontStore((s) => s.mode);
  const setMode = useSlideFontStore((s) => s.setMode);
  const applyCombo = useSlideFontStore((s) => s.applyCombo);
  const headingFontFamily = useSlideFontStore((s) => s.headingFontFamily);
  const bodyFontFamily = useSlideFontStore((s) => s.bodyFontFamily);
  const uppercaseTitles = useSlideTypographyStore((s) => s.uppercaseTitles);
  const setUppercaseTitles = useSlideTypographyStore((s) => s.setUppercaseTitles);

  const fontLabel =
    mode === 'combo'
      ? `${headingFontFamily} + ${bodyFontFamily}`
      : `${headingFontFamily} + ${bodyFontFamily}`;

  useEffect(() => {
    let cancelled = false;
    void fetchFontCombos('all').then((data) => {
      if (cancelled) return;
      const currentId = useSlideFontStore.getState().comboId;
      if (!currentId && data.combos[0]) {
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
          active={mode === 'combo'}
          label="Built-in combos"
          onClick={() => setMode('combo')}
        />
        <ModeToggle
          active={mode === 'custom'}
          label="Custom fonts"
          onClick={() => setMode('custom')}
        />
      </div>

      {mode === 'combo' ? (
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

      <TextSizeControls />
      <TextAlignmentControls />

      <label className="flex items-center gap-2 text-xs">
        <Checkbox
          id="uppercase-titles"
          checked={uppercaseTitles}
          onCheckedChange={(checked) => setUppercaseTitles(checked === true)}
        />
        Uppercase Titles
      </label>
    </SidebarSection>
  );
}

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
      className={editorSegmentClass(active, 'flex-1 rounded-md px-2 py-1.5 text-[11px] font-medium')}
    >
      {label}
    </button>
  );
}
