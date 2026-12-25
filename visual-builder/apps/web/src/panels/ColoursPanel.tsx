import { useEffect, useMemo, useState } from 'react';
import { Lock, Sparkles, TriangleAlert, X } from 'lucide-react';
import { fixedColors } from '@vb/ops';
import { ALL_PALETTES, contrastRatio, MIN_CONTRAST, nearestReadable, PALETTE_GROUPS, themeTokens, type Hex, type Operation, type Palette, type PaletteColors, type PaletteGroup } from '@vb/schema';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { api, type OwnPalette } from '../api.ts';
import { colorName, plainName } from '../editor/names.ts';
import { notify, tokensNow, useEditor } from '../editor/store.ts';
import { change, looks, mainColors, ownColor, pointing, recolor, surpriseMe } from '../editor/whole.ts';
import { ColorButton, PictureButton, Some } from '../editor/ui/filling.tsx';
import { Fold, PanelTitle } from './controls.tsx';

/** The colours of the whole post. Pointing at a palette shows it, a click takes it. */

type Make = (d: Parameters<ReturnType<typeof looks.palette>>[0]) => Operation[];
const strips = ({ bg, ink, accent, accent2 }: PaletteColors) => [bg, ink, accent, accent2 ?? accent];
/** The first ones: one of each group. */
const BEST = [...PALETTE_GROUPS.map((g) => ALL_PALETTES.find((p) => p.group === g)!), ...ALL_PALETTES].filter((p, i, all) => all.indexOf(p) === i);

function PaletteButton({ label, colors, make }: { label: string; colors: PaletteColors; make: Make }) {
  const now = tokensNow();
  const on = (['bg', 'ink', 'accent'] as const).every((k) => now[k]?.toUpperCase() === colors[k].toUpperCase());
  return (
    <PictureButton label={label} on={on} onClick={() => change(make, `Colours ${label}`)} {...pointing(make)}>
      <span className="flex h-9">{strips(colors).map((c, i) => <span key={i} className={i ? 'flex-1' : 'flex-[2]'} style={{ backgroundColor: c }} />)}</span>
    </PictureButton>
  );
}

const MAIN = ['bg', 'ink', 'accent', 'accent2'] as const;
const MORE = ['panel', 'ink-muted', 'on-accent', 'on-accent2'] as const;
type Group = PaletteGroup | 'brand' | null;

export function ColoursPanel() {
  const design = useEditor((s) => s.view!.design);
  const brand = useEditor((s) => s.loaded!.brand);
  useEditor((s) => s.pageId);
  const [group, setGroup] = useState<Group>(null);
  const [own, setOwn] = useState<OwnPalette[]>([]);
  const [name, setName] = useState('');
  useEffect(() => { let here = true; void api.palettes().then((p) => { if (here) setOwn(p); }).catch(() => {}); return () => { here = false; }; }, []);
  const fixed = useMemo(() => fixedColors(design), [design]);
  const tokens = tokensNow() as Record<string, Hex>;
  const colors = mainColors(tokens);
  const hexOf = (value: string) => (value.startsWith('$') ? tokens[value.slice(1)] : value) as Hex | undefined;
  const set = (role: keyof PaletteColors, value: string) => { const hex = hexOf(value); if (hex) change(ownColor(role, hex), 'Change colours', `own:${role}`); };
  const setMore = (token: string, value: string) => { const hex = hexOf(value); if (hex) change(() => [{ op: 'setToken', name: token, value: hex }], 'Change colours', `own:${token}`); };
  const themes = Object.keys(brand.themes).map((t) => ({ slug: t, label: plainName(t), colors: mainColors(themeTokens(brand, t)), make: looks.theme(brand, t) }));
  const shown = (p: Palette) => ({ slug: p.slug, label: plainName(p.slug), colors: p.colors, make: looks.palette(p.slug, p.colors) });
  const list = group === 'brand' ? themes : group ? ALL_PALETTES.filter((p) => p.group === group).map(shown) : BEST.map(shown);
  const hard = (['ink', 'accent', 'accent2'] as const).filter((k) => colors[k] && contrastRatio(colors[k], colors.bg) < (k === 'ink' ? MIN_CONTRAST : 2));
  const more = MORE.filter((t) => tokens[t]);
  const save = async () => { try { setOwn(await api.savePalette(name.trim() || `My colours ${own.length + 1}`, colors)); setName(''); } catch { notify('The palette could not be saved.'); } };
  const lock = (token: string) => (design.lockedTokens.includes(token) ? <span title="Chosen by hand: the agents leave it"><Lock data-testid={`token-locked-${token}`} aria-label="Chosen by hand: the agents leave it" className="size-3 text-muted-foreground" /></span> : null);

  return (
    <section aria-label="Colours of the post" className="space-y-6">
      <div className="space-y-3">
        <Button variant="secondary" size="sm" className="w-full" onClick={surpriseMe}><Sparkles /> Surprise me</Button>
        <div role="group" aria-label="Kinds of palettes" className="flex flex-wrap gap-1">
          {([null, 'brand', ...PALETTE_GROUPS] as Group[]).map((g) => <button key={g ?? 'all'} type="button" aria-pressed={group === g} onClick={() => setGroup(g)} className={cn('rounded-full border border-border px-2 py-0.5 text-xs hover:border-primary', group === g && 'bg-primary/15 text-primary')}>{g ? plainName(g) : 'All'}</button>)}
        </div>
        <Some key={group} list={list} first={12} className="grid grid-cols-3 gap-2">{(p) => <PaletteButton key={p.slug} label={p.label} colors={p.colors} make={p.make} />}</Some>
      </div>

      <div className="space-y-3">
        <PanelTitle>Your own colours</PanelTitle>
        <div className="grid grid-cols-2 gap-2.5">{MAIN.map((role) => <span key={role} className="flex items-center gap-2 text-xs"><ColorButton label={`Post colour: ${colorName(role)}`} value={colors[role] ?? colors.accent} onPick={(v) => set(role, v)} />{colorName(role)}{lock(role)}</span>)}</div>
        {hard.map((role) => {
          const better = nearestReadable(colors[role]!, colors.bg);
          return <p key={role} role="alert" className="flex flex-wrap items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400"><TriangleAlert className="size-3.5" />{role === 'ink' ? 'The text is' : `The ${colorName(role).toLowerCase()} is`} hard to read on the background.<button type="button" onClick={() => set(role, better)} className="flex items-center gap-1 underline">Take <span className="size-3.5 rounded border border-border" style={{ backgroundColor: better }} /> instead</button></p>;
        })}
        {more.length ? (
          <Fold label="More colours">
            <div className="space-y-2.5">{more.map((t) => <span key={t} className="flex items-center gap-2 text-xs"><ColorButton label={`Post colour: ${colorName(t)}`} value={tokens[t]!} onPick={(v) => setMore(t, v)} />{colorName(t)}{lock(t)}</span>)}</div>
          </Fold>
        ) : null}
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <Input aria-label="Name of your palette" placeholder="Name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} className="h-8" />
          <Button type="submit" size="sm" variant="secondary" className="h-8">Save as my palette</Button>
        </form>
      </div>

      {own.length ? (
        <div className="space-y-3">
          <PanelTitle>Your palettes</PanelTitle>
          <div className="grid grid-cols-3 gap-2">{own.map((p) => (
            <div key={p.slug} className="group/own relative">
              <PaletteButton label={p.name} colors={p.colors} make={looks.palette(p.slug, p.colors)} />
              <button type="button" aria-label={`Remove palette ${p.name}`} onClick={() => void api.removePalette(p.slug).then(setOwn).catch(() => notify('The palette could not be removed.'))} className="absolute -top-1.5 -right-1.5 hidden size-4 items-center justify-center rounded-full border border-border bg-card group-focus-within/own:flex group-hover/own:flex"><X className="size-3" /></button>
            </div>
          ))}</div>
        </div>
      ) : null}

      {fixed.length ? (
        <div className="space-y-2">
          <PanelTitle>Colours apart from the palette</PanelTitle>
          <p className="text-xs text-muted-foreground">They stay when the palette changes. Click one to change it everywhere.</p>
          <div className="flex flex-wrap gap-1.5">{fixed.slice(0, 24).map((f, i) => <ColorButton key={i} label={`Colour ${f.color}, used ${f.count} times`} value={f.color} onPick={(v) => recolor(f.color, v as Hex)} className="size-6" />)}</div>
        </div>
      ) : null}
    </section>
  );
}
