import { patternInside } from '@vb/ops';
import { layerCss, tokensCss } from '@vb/renderer';
import { FADES, GRADIENT_STOPS_MAX, GRADIENTS, PATTERNS, type BackgroundLayer, type Color, type Fade, type Filling, type Gradient, type PatternLayer } from '@vb/schema';
import { ArrowUp, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { tokensNow, useEditor } from '../store.ts';
import { cn } from '@/lib/utils';
import { ColorPicker } from './color-picker.tsx';
import { Choice, Slide } from './fields.tsx';

/** Gradients and patterns: the small pictures to pick from, and everything that can be changed about one. */

const NO_PICTURES = { assetUrl: () => '' };
/** So many first; the rest behind "Show all". */
export const FIRST = 8;

/** The small pictures show the middle of a page, so that a pattern can be seen. */
const VIEW = { w: 300, h: 375 };
export function LayerPicture({ layers }: { layers: BackgroundLayer[] }) {
  const tokens = tokensNow();
  const inner = layers.map((l) => `<div style="position:absolute;inset:0;${layerCss(l, { ctx: NO_PICTURES, tokens }).replaceAll('"', '&quot;')}"></div>`).join('');
  return (
    <span className="relative block w-full overflow-hidden" style={{ aspectRatio: '4 / 5', containerType: 'inline-size' }}>
      <span
        className="absolute top-0 left-0 block" style={{ width: VIEW.w, height: VIEW.h, transformOrigin: '0 0', transform: `scale(calc(100cqw / ${VIEW.w}px))` }}
        // Only our own CSS: names of colours, numbers and patterns of the catalogue.
        dangerouslySetInnerHTML={{ __html: `<div style="position:absolute;inset:0;${tokensCss(tokens).replaceAll('"', '&quot;')};background:var(--bg)">${inner}</div>` }}
      />
    </span>
  );
}

export function PictureButton({ label, on, onClick, children, ...pointer }: { label: string; on?: boolean; onClick: () => void; children: React.ReactNode } & Pick<React.ComponentProps<'button'>, 'onPointerEnter' | 'onPointerLeave' | 'onFocus' | 'onBlur'>) {
  return <button type="button" title={label} aria-label={label} aria-pressed={!!on} onClick={onClick} {...pointer} className={cn('block overflow-hidden rounded-lg border border-border hover:border-primary', on && 'ring-2 ring-primary')}>{children}</button>;
}

/** The best first, everything on request. */
export function Some<T>({ list, first = FIRST, className, children }: { list: readonly T[]; first?: number; className: string; children: (x: T) => React.ReactNode }) {
  const [all, setAll] = useState(false);
  return (
    <div className="space-y-2.5">
      <div className={className}>{(all ? list : list.slice(0, first)).map(children)}</div>
      {list.length > first ? <button type="button" onClick={() => setAll(!all)} className="block text-xs text-primary hover:underline">{all ? 'Show fewer' : `Show all ${list.length}`}</button> : null}
    </div>
  );
}

export function ColorButton({ label, value, onPick, className }: { label: string; value: Color; onPick: (v: Color) => void; className?: string }) {
  useEditor((s) => s.view?.design);
  const now = value.startsWith('$') ? tokensNow()[value.slice(1)] ?? '#000000' : value;
  return (
    <Popover>
      <PopoverTrigger title={label} aria-label={label} className={cn('size-7 shrink-0 rounded-md border border-border', className)} style={{ backgroundColor: now }} />
      <PopoverContent className="w-60"><ColorPicker now={now.toUpperCase()} onPick={(v) => onPick(v as Color)} /></PopoverContent>
    </Popover>
  );
}

export const patternPicture = (slug: PatternLayer['pattern']): BackgroundLayer[] => [{ type: 'pattern', pattern: slug, color: '$ink', opacity: 0.6 }];

export type OnFilling<T> = (next: T, slider?: boolean) => void;
const percent = (v: number) => `${Math.round(v * 100)}%`;
export const Strength = ({ value, onValue }: { value: number; onValue: (v: number) => void }) => <Slide label="Strength" min={0} max={1} step={0.01} value={value} show={percent(value)} onChange={onValue} />;

/** Where a gradient runs to, as in CSS: 0° is up, 90° to the right. */
const DIRECTIONS = [[0, 'up'], [45, 'up and right'], [90, 'right'], [135, 'down and right'], [180, 'down'], [225, 'down and left'], [270, 'left'], [315, 'up and left']] as const;
export function DirectionField({ angle, onAngle }: { angle: number; onAngle: (angle: number, slider?: boolean) => void }) {
  const now = Math.round(((angle % 360) + 360) % 360);
  return (
    <div className="space-y-2">
      <Slide label="Direction" min={0} max={360} value={now} show={`${now}°`} onChange={(v) => onAngle(v % 360, true)} />
      <div role="group" aria-label="Ready directions" className="flex justify-between gap-0.5">
        {DIRECTIONS.map(([deg, name]) => (
          <button key={deg} type="button" title={`To the ${name}, ${deg}°`} aria-label={`Direction ${name}`} aria-pressed={now === deg} onClick={() => onAngle(deg)} className={cn('flex size-7 items-center justify-center rounded-md border border-border hover:border-primary', now === deg && 'bg-primary/15 text-primary')}>
            <ArrowUp className="size-3.5" style={{ transform: `rotate(${deg}deg)` }} />
          </button>
        ))}
      </div>
    </div>
  );
}

const SHAPES = [{ value: 'line', name: 'Straight' }, { value: 'round', name: 'Round' }, { value: 'circle', name: 'In a circle' }] as const;
export function GradientFields({ value: g, onValue }: { value: Gradient; onValue: OnFilling<Gradient> }) {
  const shape = g.shape ?? 'line';
  const at = g.at ?? { x: 0.5, y: 0.5 };
  const via = g.via ?? [];
  const setVia = (next: typeof via, slider?: boolean) => { const { via: _old, ...rest } = g; onValue(next.length ? { ...rest, via: next } : rest, slider); };
  return (
    <div className="space-y-3">
      <Choice label="Kind of gradient" value={shape} options={SHAPES} onValue={(s) => onValue({ ...g, shape: s })} />
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-xs"><ColorButton label="First colour" value={g.from} onPick={(from) => onValue({ ...g, from }, true)} />First colour</div>
        {via.map((s, i) => (
          <div key={i} className="flex items-center gap-2">
            <ColorButton label={`Colour ${i + 2}`} value={s.color} onPick={(color) => setVia(via.map((x, k) => (k === i ? { ...x, color } : x)), true)} />
            <div className="min-w-0 flex-1"><Slide label="Place" min={0} max={1} step={0.01} value={s.at} show={percent(s.at)} onChange={(v) => setVia(via.map((x, k) => (k === i ? { ...x, at: v } : x)), true)} /></div>
            <button type="button" aria-label={`Remove colour ${i + 2}`} onClick={() => setVia(via.filter((_, k) => k !== i))} className="text-muted-foreground hover:text-primary"><X className="size-4" /></button>
          </div>
        ))}
        <div className="flex items-center gap-2 text-xs"><ColorButton label="Last colour" value={g.to} onPick={(to) => onValue({ ...g, to }, true)} />Last colour</div>
        {via.length < GRADIENT_STOPS_MAX ? <button type="button" onClick={() => setVia([...via, { color: '$accent', at: Math.min(1, Math.max(0, via.length ? (via.at(-1)!.at + 1) / 2 : 0.5)) }])} className="flex items-center gap-1 text-xs text-primary hover:underline"><Plus className="size-3" /> Add a colour</button> : null}
      </div>
      {shape !== 'round' ? <DirectionField angle={g.angle} onAngle={(angle, slider) => onValue({ ...g, angle }, slider)} /> : <p className="text-xs text-muted-foreground">A round gradient has no direction: move its middle instead.</p>}
      {shape !== 'line' ? (
        <>
          <Slide label="Middle, from the left" min={0} max={1} step={0.01} value={at.x} show={percent(at.x)} onChange={(x) => onValue({ ...g, at: { ...at, x } }, true)} />
          <Slide label="Middle, from the top" min={0} max={1} step={0.01} value={at.y} show={percent(at.y)} onChange={(y) => onValue({ ...g, at: { ...at, y } }, true)} />
        </>
      ) : null}
      <Strength value={g.opacity ?? 1} onValue={(opacity) => onValue({ ...g, opacity }, true)} />
    </div>
  );
}

const FADE_NAMES: Record<Fade, string> = { 'top-left': 'top left corner', top: 'top', 'top-right': 'top right corner', left: 'left', middle: 'middle', right: 'right', 'bottom-left': 'bottom left corner', bottom: 'bottom', 'bottom-right': 'bottom right corner' };
export function PatternFields({ value: p, onValue }: { value: PatternLayer; onValue: OnFilling<PatternLayer> }) {
  const { fade, ...noFade } = p;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-xs"><ColorButton label="Pattern colour" value={p.color} onPick={(color) => onValue({ ...p, color }, true)} />Colour</div>
      <Strength value={p.opacity} onValue={(opacity) => onValue({ ...p, opacity }, true)} />
      <Slide label="Size" min={0.25} max={5} step={0.05} value={p.scale ?? 1} show={percent(p.scale ?? 1)} onChange={(scale) => onValue({ ...p, scale }, true)} />
      <Slide label="Turned" min={-180} max={180} value={p.angle ?? 0} show={`${p.angle ?? 0}°`} onChange={(angle) => onValue({ ...p, angle }, true)} />
      <div className="flex items-center justify-between gap-3 text-xs">
        <span>Fades out towards</span>
        <div className="grid grid-cols-3 gap-0.5">
          {FADES.map((f) => <button key={f} type="button" title={FADE_NAMES[f]} aria-label={`Fade to the ${FADE_NAMES[f]}`} aria-pressed={fade === f} onClick={() => onValue(fade === f ? noFade : { ...p, fade: f })} className={cn('size-5 rounded border border-border hover:border-primary', fade === f && 'bg-primary')} />)}
        </div>
      </div>
    </div>
  );
}

/** For a box or a shape: a gradient, a pattern or neither. */
export function FillingChoice({ value, onValue }: { value: Filling | null; onValue: OnFilling<Filling | null> }) {
  return (
    <div className="space-y-4">
      {value ? <button type="button" onClick={() => onValue(null)} className="w-full rounded-md border border-border py-1 text-xs hover:bg-muted">Only the colour</button> : null}
      {value?.type === 'gradient' ? <GradientFields value={value} onValue={onValue} /> : value ? <PatternFields value={value} onValue={onValue} /> : null}
      <p className="text-xs text-muted-foreground">Gradients</p>
      <Some list={GRADIENTS} first={4} className="grid grid-cols-4 gap-1.5">{(g) => <PictureButton key={g.slug} label={g.name} onClick={() => onValue(g.layer)}><LayerPicture layers={[g.layer]} /></PictureButton>}</Some>
      <p className="text-xs text-muted-foreground">Patterns</p>
      <Some list={PATTERNS} className="grid grid-cols-4 gap-1.5">{(p) => <PictureButton key={p.slug} label={p.name} on={value?.type === 'pattern' && value.pattern === p.slug} onClick={() => onValue(patternInside(p.slug, value))}><LayerPicture layers={patternPicture(p.slug)} /></PictureButton>}</Some>
    </div>
  );
}
