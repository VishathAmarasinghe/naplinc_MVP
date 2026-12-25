import { useEffect, useRef } from 'react';
import { Lock } from 'lucide-react';
import { themeTokens, type Hex } from '@vb/schema';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { usePreviewStore } from '../canvas/usePreview.ts';
import { useProject } from '../state/projectStore.ts';

/**
 * A native colour input: every `input` event previews; the browser's `change` (picker closed) commits once.
 * React's onChange is the `input` event, so the commit listens to the native event.
 */
export function ColorInput({ value, label, onPreview, onCommit }: { value: string; label: string; onPreview: (hex: Hex) => void; onCommit: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const commit = useRef(onCommit);
  commit.current = onCommit;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fn = () => commit.current();
    el.addEventListener('change', fn);
    return () => el.removeEventListener('change', fn);
  }, []);
  return (
    <input
      ref={ref}
      type="color"
      aria-label={label}
      value={value.toLowerCase()}
      onChange={(e) => onPreview(e.target.value.toUpperCase() as Hex)}
      className="h-7 w-10 cursor-pointer rounded border bg-transparent p-0.5"
    />
  );
}

/** Theme colours: base tokens (variants follow), a lock mark on hand-edited ones, and the theme switch. */
export function ThemePanel() {
  const design = useProject((s) => s.design);
  const brand = useProject((s) => s.brand);
  const preview = usePreviewStore((s) => s.previewDesign);
  if (!design || !brand) return null;
  const tokens = (preview ?? design).tokens;
  const base = Object.keys(tokens).filter((k) => !/-(dark|light)$/.test(k));
  const themes = Object.keys(brand.themes);
  // A post made from a template has that template's colours, which are none of the brand's themes.
  const own = design.theme in brand.themes ? [] : [{ value: design.theme, label: 'From the template' }];
  const items = [...own, ...themes.map((t) => ({ value: t, label: t }))];

  return (
    <section aria-label="Theme" className="space-y-3">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Theme</h3>
      <Select
        items={items}
        value={design.theme}
        onValueChange={(t) => t && t !== design.theme && t in brand.themes && void useProject.getState().applyOps([{ op: 'setTheme', theme: t as string, tokens: themeTokens(brand, t as string) }], 'Theme')}
      >
        <SelectTrigger aria-label="Theme" className="h-7 w-full"><SelectValue /></SelectTrigger>
        <SelectContent>
          {items.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
        </SelectContent>
      </Select>
      <div className="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1.5">
        {base.map((name) => (
          <div key={name} className="contents">
            <Label className="flex items-center gap-1 font-mono text-xs">
              {name}
              {design.lockedTokens.includes(name) && <Lock data-testid={`token-locked-${name}`} aria-label="Edited by hand; agents leave it" className="size-3 text-muted-foreground" />}
            </Label>
            <ColorInput
              label={name}
              value={tokens[name]!}
              onPreview={(hex) => usePreviewStore.getState().preview([{ op: 'setToken', name, value: hex }])}
              onCommit={() => void usePreviewStore.getState().commit('Theme colour')}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
