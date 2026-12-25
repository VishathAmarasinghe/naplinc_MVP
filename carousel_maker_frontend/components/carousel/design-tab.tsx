'use client';

import { fixedColors, alternateOf } from '@vb/ops';
import {
  ALL_PALETTES, contrastRatio, DECORATIONS, FONT_CATALOG, FONT_PAIRS, FONT_ROLES, GRADIENTS, MIN_CONTRAST, nearestReadable, PALETTE_GROUPS, pageFonts, PATTERNS, resolveFonts, TEXTURES,
  type BackgroundLayer, type FontRole, type Hex, type Palette, type PaletteColors, type PaletteGroup,
} from '@vb/schema';
import { ArrowDown, ArrowUp, Dices, Eye, EyeOff, ImagePlus, LoaderCircle, Trash2, TriangleAlert, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { chooseFile, uploadPicture } from '@/lib/carousel/add';
import { api, type OwnPalette } from '@/lib/carousel/api';
import { addDecoration } from '@/lib/carousel/decorate';
import { useFontsOf } from '@/lib/carousel/preview-fonts';
import { makeReadable, showText, useReading } from '@/lib/carousel/reading';
import { notify, pageNow, tokensNow, useCarousel } from '@/lib/carousel/store';
import { useUi } from '@/lib/carousel/ui';
import { addLayer, addPictureBehind, alternate, change, changeLayer, looks, moveLayer, pointing, recolor, removeLayer, setRoleFont, surpriseMe } from '@/lib/carousel/whole';
import { cn } from '@/lib/utils';
import { BrandSection } from './brand-section';
import { Choice, Slide } from './fields';
import { ColorButton, GradientFields, LayerPicture, PatternFields, patternPicture, PictureButton, readyPattern, Some, Strength } from './filling';
import { TemplateSection } from './template-section';

const SCOPES = [{ value: 'all', name: 'All slides' }, { value: 'one', name: 'Only this slide' }] as const;

/** The look of the whole carousel. Pointing at something shows it on the open slide, a click takes it. */
export function DesignTab() {
  const design = useCarousel((s) => s.view?.design);
  useCarousel((s) => s.pageId);
  const scope = useUi((s) => s.scope);
  const sections = useUi((s) => s.sections);
  if (!design || !pageNow()) return null;
  return (
    <div className="space-y-4">
      <Button className="w-full" onClick={surpriseMe}><Dices /> Surprise me</Button>
      <Choice label="What changes" value={scope} options={SCOPES} onValue={(v) => useUi.setState({ scope: v })} />
      <HardToRead />
      <Accordion multiple value={sections} onValueChange={(v) => useUi.setState({ sections: v as string[] })}>
        {([['template', 'Template', TemplateSection], ['colours', 'Colours', Colours], ['fonts', 'Fonts', Fonts], ['background', 'Background', Background], ['decorations', 'Decorations', Decorations], ['brand', 'Brand', BrandSection]] as const).map(([key, name, Part]) => (
          <AccordionItem key={key} value={key}>
            <AccordionTrigger>{name}</AccordionTrigger>
            <AccordionContent><div className="space-y-4 pb-3"><Part /></div></AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}

const Small = ({ children }: { children: React.ReactNode }) => <p className="text-xs text-muted-foreground">{children}</p>;

function HardToRead() {
  const { texts, asking } = useReading();
  const pages = useCarousel((s) => s.view!.design.pages);
  if (!texts.length) return asking ? <p className="flex items-center gap-2 text-xs text-muted-foreground"><LoaderCircle className="size-3 animate-spin" /> Checking that the words can be read</p> : null;
  const can = texts.filter((t) => t.use);
  return (
    <div role="status" data-hard-to-read className="space-y-2 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-xs">
      <p className="flex items-center gap-2 font-medium"><TriangleAlert className="size-4 shrink-0 text-amber-600" />{texts.length === 1 ? 'One text is' : `${texts.length} texts are`} hard to read</p>
      <ul className="max-h-32 space-y-0.5 overflow-y-auto">
        {texts.map((t) => <li key={t.nodeId}><button type="button" title={t.message} onClick={() => showText(t)} className="w-full truncate text-left hover:underline">Slide {pages.findIndex((p) => p.id === t.pageId) + 1}: {t.name}</button></li>)}
      </ul>
      {can.length ? <Button size="sm" variant="secondary" className="w-full" onClick={() => makeReadable(can)}>Make {can.length === 1 ? 'it' : can.length === texts.length ? 'them' : `${can.length} of them`} readable</Button> : null}
      {can.length < texts.length ? <p>{can.length ? 'For the others no' : 'No'} single colour reads there: make the pattern, gradient or picture behind the words weaker.</p> : null}
    </div>
  );
}

// ── Colours ──────────────────────────────────────────────────────────────────────────────────────────────────────

const strips = ({ bg, ink, accent, accent2 }: PaletteColors) => [bg, ink, accent, accent2 ?? accent];
const nameOfPalette = (slug: string) => { const [group, n] = slug.split('-'); return `${group!.charAt(0).toUpperCase()}${group!.slice(1)} ${n}`; };
/** The first ones: one of each group. */
const BEST = [...PALETTE_GROUPS.map((g) => ALL_PALETTES.find((p) => p.group === g)!), ...ALL_PALETTES].filter((p, i, all) => all.indexOf(p) === i);

function PaletteButton({ name, label, colors }: { name: string; label: string; colors: PaletteColors }) {
  const now = tokensNow();
  const on = (['bg', 'ink', 'accent'] as const).every((k) => now[k]?.toUpperCase() === colors[k].toUpperCase());
  const make = looks.palette(name, colors);
  return <PictureButton label={label} on={on} onClick={() => change(make, `Palette ${label}`)} {...pointing(make)}><span className="flex h-9">{strips(colors).map((c, i) => <span key={i} className={i ? 'flex-1' : 'flex-[2]'} style={{ backgroundColor: c }} />)}</span></PictureButton>;
}

const ROLES = [['bg', 'Background'], ['ink', 'Text'], ['accent', 'Accent'], ['accent2', 'Second accent']] as const;
const ALTERNATE = [{ value: 'none', name: 'All alike' }, { value: 'accent', name: 'On accent' }, { value: 'tint', name: 'Second colour' }] as const;

function Colours() {
  const design = useCarousel((s) => s.view!.design);
  const [group, setGroup] = useState<PaletteGroup | null>(null);
  const [own, setOwn] = useState<OwnPalette[]>([]);
  const [name, setName] = useState('');
  useEffect(() => { void api.palettes().then(setOwn).catch(() => {}); }, []);
  const fixed = useMemo(() => fixedColors(design), [design]);
  const tokens = tokensNow();
  const colors: PaletteColors = { bg: tokens.bg!, ink: tokens.ink!, accent: tokens.accent!, ...(tokens.accent2 ? { accent2: tokens.accent2 } : {}) };
  const set = (role: keyof PaletteColors, value: string) => {
    const hex = (value.startsWith('$') ? tokens[value.slice(1)] : value) as Hex | undefined;
    if (hex) change(looks.palette('own', { ...colors, [role]: hex }), 'Change colours', `own:${role}`);
  };
  const list: Palette[] = group ? ALL_PALETTES.filter((p) => p.group === group) : BEST;
  const hard = (['ink', 'accent', 'accent2'] as const).filter((k) => colors[k] && contrastRatio(colors[k], colors.bg) < (k === 'ink' ? MIN_CONTRAST : 2));
  const every = design.pages.map((p) => alternateOf(design, p)).find((k) => k) ?? 'none';
  const save = async () => { try { setOwn(await api.savePalette(name.trim() || `My colours ${own.length + 1}`, colors)); setName(''); } catch { notify('The palette could not be saved.'); } };
  return (
    <>
      <div className="flex flex-wrap gap-1">
        {[null, ...PALETTE_GROUPS].map((g) => <button key={g ?? 'all'} type="button" aria-pressed={group === g} onClick={() => setGroup(g)} className={cn('rounded-full border border-border px-2 py-0.5 text-xs capitalize hover:border-primary', group === g && 'bg-primary/15 text-primary')}>{g ?? 'All'}</button>)}
      </div>
      <Some key={group} list={list} first={9} className="grid grid-cols-3 gap-2">{(p) => <PaletteButton key={p.slug} name={p.slug} label={nameOfPalette(p.slug)} colors={p.colors} />}</Some>

      <div className="space-y-2">
        <Small>Your own colours</Small>
        <div className="grid grid-cols-2 gap-2">{ROLES.map(([role, label]) => <span key={role} className="flex items-center gap-2 text-xs"><ColorButton label={`Carousel colour: ${label.toLowerCase()}`} value={colors[role] ?? colors.accent} onPick={(v) => set(role, v)} />{label}</span>)}</div>
        {hard.map((role) => {
          const better = nearestReadable(colors[role]!, colors.bg);
          return <p key={role} className="flex flex-wrap items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400"><TriangleAlert className="size-3.5" />{role === 'ink' ? 'The text is' : 'This accent is'} hard to read on the background.<button type="button" onClick={() => set(role, better)} className="flex items-center gap-1 underline">Take <span className="size-3.5 rounded border border-border" style={{ backgroundColor: better }} /> instead</button></p>;
        })}
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <Input aria-label="Name of your palette" placeholder="Name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} className="h-8" />
          <Button type="submit" size="sm" variant="secondary">Save as my palette</Button>
        </form>
      </div>
      {own.length ? (
        <div className="space-y-2">
          <Small>Your palettes</Small>
          <div className="grid grid-cols-3 gap-2">{own.map((p) => (
            <div key={p.slug} className="group/own relative"><PaletteButton name={p.slug} label={p.name} colors={p.colors} />
              <button type="button" aria-label={`Remove palette ${p.name}`} onClick={() => void api.removePalette(p.slug).then(setOwn).catch(() => notify('The palette could not be removed.'))} className="absolute -top-1.5 -right-1.5 hidden size-4 items-center justify-center rounded-full border border-border bg-card group-focus-within/own:flex group-hover/own:flex"><X className="size-3" /></button>
            </div>
          ))}</div>
        </div>
      ) : null}
      <div className="space-y-2"><Small>Every second slide</Small><Choice label="Every second slide" value={every} options={ALTERNATE} onValue={(v) => alternate(v === 'none' ? null : v)} /></div>
      {fixed.length ? (
        <div className="space-y-2">
          <Small>Colours that do not follow the palette. Click one to change it everywhere.</Small>
          <div className="flex flex-wrap gap-1.5">{fixed.slice(0, 24).map((f, i) => <ColorButton key={i} label={`Fixed colour ${f.color}, ${f.count} times`} value={f.color} onPick={(v) => recolor(f.color, v)} className="size-6" />)}</div>
        </div>
      ) : null}
    </>
  );
}

// ── Fonts ────────────────────────────────────────────────────────────────────────────────────────────────────────

const JOBS: Record<FontRole, string> = { heading: 'Titles', secondary: 'Subtitles', body: 'Body text', accent: 'Accent' };
const PAIRS = [...FONT_PAIRS].sort((a, b) => Number(b.featured) - Number(a.featured));
const PAIR_FONTS = PAIRS.flatMap((p) => [p.heading, p.body]);

function Fonts() {
  const design = useCarousel((s) => s.view!.design);
  const brand = useCarousel((s) => s.loaded!.brand);
  const now = resolveFonts(pageFonts(design, pageNow() ?? undefined), brand);
  useFontsOf(PAIR_FONTS);
  return (
    <>
      <Some list={PAIRS} first={6} className="grid grid-cols-2 gap-2">
        {(p) => {
          const make = looks.fonts(p);
          return (
            <PictureButton key={p.slug} label={`${p.heading.family} with ${p.body.family}`} on={now.heading.family === p.heading.family && now.body.family === p.body.family} onClick={() => change(make, `Fonts ${p.heading.family}`)} {...pointing(make)}>
              <span className="block px-2 py-1.5 text-left"><span className="block truncate text-base leading-tight" style={{ fontFamily: `'${p.heading.family}'`, fontWeight: p.heading.weight }}>{p.heading.family}</span><span className="block truncate text-xs text-muted-foreground" style={{ fontFamily: `'${p.body.family}'`, fontWeight: p.body.weight }}>{p.body.family}</span></span>
            </PictureButton>
          );
        }}
      </Some>
      <div className="space-y-1.5">
        <Small>Font by font</Small>
        {FONT_ROLES.map((r) => <FontOf key={r} role={r} family={now[r].family} weight={now[r].weight} />)}
      </div>
    </>
  );
}

function FontOf({ role, family, weight }: { role: FontRole; family: string; weight: number }) {
  const [find, setFind] = useState('');
  const near = (weights: readonly number[]) => weights.reduce((b, w) => (Math.abs(w - weight) < Math.abs(b - weight) ? w : b), weights[0]!);
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{JOBS[role]}</span>
      <Popover onOpenChange={() => setFind('')}>
        <PopoverTrigger aria-label={`Font of ${JOBS[role].toLowerCase()}`} className="max-w-40 truncate rounded-md border border-border px-2 py-1 text-sm hover:border-primary">{family}</PopoverTrigger>
        <PopoverContent className="w-60">
          <Input autoFocus placeholder="Find a font" aria-label="Find a font" value={find} onChange={(e) => setFind(e.target.value)} className="h-8" />
          <div className="max-h-64 overflow-y-auto">{FONT_CATALOG.filter((f) => f.family.toLowerCase().includes(find.trim().toLowerCase())).map((f) => <button key={f.family} type="button" onClick={() => setRoleFont(role, { family: f.family, weight: near(f.weights) })} className={cn('block w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted', f.family === family && 'text-primary')}>{f.family}</button>)}</div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

// ── Background ───────────────────────────────────────────────────────────────────────────────────────────────────

const LAYER_NAMES: Record<BackgroundLayer['type'], string> = { solid: 'Colour', gradient: 'Gradient', dots: 'Dots', pattern: 'Pattern', texture: 'Texture', image: 'Picture', overlay: 'Colour over it' };
const nameOfLayer = (l: BackgroundLayer) => (l.type === 'pattern' ? PATTERNS.find((p) => p.slug === l.pattern)?.name : l.type === 'texture' ? TEXTURES.find((t) => t.slug === l.texture)?.name : undefined) ?? LAYER_NAMES[l.type];

function Background() {
  useCarousel((s) => s.view!.design);
  const [busy, setBusy] = useState(false);
  const layers = pageNow()!.background;
  const pattern = layers.find((l) => l.type === 'pattern');
  const picture = async () => {
    const file = await chooseFile();
    if (!file) return;
    setBusy(true);
    const asset = await uploadPicture(file);
    setBusy(false);
    if (asset) addPictureBehind(asset);
  };
  const choice = (key: string, label: string, make: ReturnType<typeof looks.gradient>, shown: BackgroundLayer[], on: boolean) => <PictureButton key={key} label={label} on={on} onClick={() => change(make, label)} {...pointing(make)}><LayerPicture layers={shown} /></PictureButton>;
  return (
    <>
      <div className="space-y-2"><Small>Patterns</Small>
        <Some list={PATTERNS} className="grid grid-cols-4 gap-1.5">{(p) => choice(p.slug, p.name, looks.pattern(readyPattern(p.slug, pattern)), patternPicture(p.slug), pattern?.pattern === p.slug)}</Some>
      </div>
      <div className="space-y-2"><Small>Gradients</Small>
        <Some list={GRADIENTS} className="grid grid-cols-4 gap-1.5">{(g) => choice(g.slug, g.name, looks.gradient(g.layer), [g.layer], false)}</Some>
      </div>
      <div className="space-y-2"><Small>Textures</Small>
        <div className="grid grid-cols-5 gap-1.5">{TEXTURES.map((t) => {
          const layer: BackgroundLayer = { type: 'texture', texture: t.slug, color: '$ink', opacity: 0.12 };
          return choice(t.slug, t.name, looks.ground((l) => [...l.filter((x) => x.type !== 'texture'), layer]), [{ ...layer, opacity: 0.6 }], layers.some((l) => l.type === 'texture' && l.texture === t.slug));
        })}</div>
      </div>
      <Button variant="secondary" size="sm" className="w-full" disabled={busy} onClick={() => void picture()}>{busy ? <LoaderCircle className="animate-spin" /> : <ImagePlus />} Picture behind the slide</Button>
      <div className="space-y-2">
        <Small>Layers of this slide, the top one first</Small>
        <ul className="space-y-1.5">{layers.map((l, i) => <Layer key={`${i}${l.type}`} layer={l} index={i} last={layers.length - 1} />).reverse()}</ul>
        <div className="flex flex-wrap gap-1.5 text-xs">
          {([['Colour', { type: 'overlay', color: '$accent', opacity: 0.2 }], ['Gradient', GRADIENTS[0]!.layer], ['Pattern', readyPattern('grid')]] as const).map(([name, layer]) => <button key={name} type="button" onClick={() => addLayer(layer)} className="rounded-md border border-border px-2 py-1 hover:border-primary">+ {name}</button>)}
        </div>
      </div>
    </>
  );
}

function Layer({ layer, index, last }: { layer: BackgroundLayer; index: number; last: number }) {
  const [open, setOpen] = useState(false);
  const name = nameOfLayer(layer);
  const set = (next: BackgroundLayer, slider?: boolean) => changeLayer(index, () => next, `Change ${name.toLowerCase()}`, slider ? `layer:${index}` : undefined);
  const icon = 'flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-primary disabled:opacity-30 [&_svg]:size-3.5';
  return (
    <li className="rounded-lg border border-border" data-ground-layer={layer.type}>
      <div className="flex items-center gap-0.5 p-1">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={cn('min-w-0 flex-1 truncate px-1.5 text-left text-xs hover:text-primary', layer.off && 'opacity-50')}>{name}</button>
        <button type="button" aria-label={`Move ${name} up`} disabled={index === last} onClick={() => moveLayer(index, 1)} className={icon}><ArrowUp /></button>
        <button type="button" aria-label={`Move ${name} down`} disabled={index === 0} onClick={() => moveLayer(index, -1)} className={icon}><ArrowDown /></button>
        <button type="button" aria-label={`${layer.off ? 'Show' : 'Hide'} ${name}`} onClick={() => { const { off, ...rest } = layer; set((off ? rest : { ...layer, off: true }) as BackgroundLayer); }} className={icon}>{layer.off ? <EyeOff /> : <Eye />}</button>
        <button type="button" aria-label={`Remove ${name}`} onClick={() => removeLayer(index)} className={icon}><Trash2 /></button>
      </div>
      {open ? <div className="border-t border-border p-2.5"><LayerFields layer={layer} set={set} /></div> : null}
    </li>
  );
}

function LayerFields({ layer: l, set }: { layer: BackgroundLayer; set: (next: BackgroundLayer, slider?: boolean) => void }) {
  if (l.type === 'gradient') return <GradientFields value={l} onValue={set} />;
  if (l.type === 'pattern') return <PatternFields value={l} onValue={set} />;
  const strength = <Strength value={l.opacity ?? 1} onValue={(opacity) => set({ ...l, opacity } as BackgroundLayer, true)} />;
  if (l.type === 'image') {
    return (
      <div className="space-y-3">
        <Slide label="From the left" min={0} max={1} step={0.01} value={l.focus.x} show={`${Math.round(l.focus.x * 100)}%`} onChange={(x) => set({ ...l, focus: { ...l.focus, x } }, true)} />
        <Slide label="From the top" min={0} max={1} step={0.01} value={l.focus.y} show={`${Math.round(l.focus.y * 100)}%`} onChange={(y) => set({ ...l, focus: { ...l.focus, y } }, true)} />
        {strength}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-xs"><ColorButton label="Layer colour" value={l.color} onPick={(color) => set({ ...l, color }, true)} />Colour</div>
      {strength}
      {l.type === 'texture' ? <Slide label="Size" min={0.25} max={5} step={0.05} value={l.scale ?? 1} show={`${Math.round((l.scale ?? 1) * 100)}%`} onChange={(scale) => set({ ...l, scale }, true)} /> : null}
      {l.type === 'dots' ? <Slide label="Distance" min={8} max={160} value={l.gap} show={String(l.gap)} onChange={(gap) => set({ ...l, gap }, true)} /> : null}
    </div>
  );
}

// ── Decorations ──────────────────────────────────────────────────────────────────────────────────────────────────

function Decorations() {
  const scope = useUi((s) => s.scope);
  return (
    <>
      <Small>{scope === 'all' ? 'A click puts it on every slide, linked: a change on one changes all.' : 'A click puts it on this slide.'} Then drag, turn and scale it as you like, also over the edge.</Small>
      <Some list={DECORATIONS} className="grid grid-cols-4 gap-1.5">
        {(d) => (
          <PictureButton key={d.slug} label={d.name} onClick={() => addDecoration(d)}>
            <svg viewBox={`${-d.w * 0.06} ${-d.h * 0.06} ${d.w * 1.12} ${d.h * 1.12}`} className="aspect-square w-full p-2 text-primary" aria-hidden><path d={d.d} {...(d.line ? { fill: 'none', stroke: 'currentColor', strokeWidth: d.line, strokeLinecap: 'round', strokeLinejoin: 'round' } : { fill: 'currentColor' })} /></svg>
          </PictureButton>
        )}
      </Some>
      <Small>Your own pictures, SVG drawings and emoji are under Add. They can do the same.</Small>
    </>
  );
}
