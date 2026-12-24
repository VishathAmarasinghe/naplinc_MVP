'use client';

import { FONT_ROLES, resolveFonts, type Anchor, type ElementNode, type ImageNode } from '@vb/schema';
import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceAround, AlignStartHorizontal, AlignStartVertical, AlignVerticalSpaceAround,
  ArrowLeft, FoldVertical, MoveDown, MoveUp, PanelLeftClose, Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo } from 'react';
import { ThemeToggle } from '@/components/app-shell/theme-toggle';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { backToPlace, isShifted } from '@/lib/carousel/actions';
import { align, spread, type Edge } from '@/lib/carousel/align';
import { around } from '@/lib/carousel/geometry';
import { handlesOf, placeAt, sizeTo, turnTo } from '@/lib/carousel/gestures';
import { setField, swatches } from '@/lib/carousel/look';
import { nameAll } from '@/lib/carousel/slides';
import { isPinned, nodeOf, useCarousel, useLive } from '@/lib/carousel/store';
import { styleKind } from '@/lib/carousel/style';
import { boxLook, setPadding, setRadius } from '@/lib/carousel/surface';
import { selectionKey, useUi, type Tab } from '@/lib/carousel/ui';
import { cn } from '@/lib/utils';
import { AddTab } from './add-tab';
import { Choice, NumberField, Slide, Title, Tool } from './fields';
import { LayersList } from './layers-list';

const TABS: Tab[] = ['design', 'add', 'part'];

/** "Design" is for the whole carousel, "Add" for new parts; "Part" opens by itself when something is selected. */
export function LeftSidebar({ onFold }: { onFold: () => void }) {
  const key = useCarousel((s) => selectionKey(s.chosen));
  const byHand = useUi((s) => s.tab);
  const tab = byHand?.for === key || !key ? byHand?.tab ?? 'design' : 'part';
  // It stays open when nothing is selected any more: the layers are there.
  useEffect(() => { if (key && useUi.getState().tab?.for !== key) useUi.setState({ tab: { tab: 'part', for: key } }); }, [key]);
  return (
    <aside className="flex h-full w-[300px] shrink-0 flex-col border-r border-border bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <Sparkles className="size-4 shrink-0 text-primary" />
          <span className="truncate text-sm font-semibold">Carousel Maker</span>
        </div>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Button variant="ghost" size="icon" aria-label="Fold the sidebar away" onClick={onFold}><PanelLeftClose /></Button>
        </div>
      </div>
      <div className="space-y-3 p-4 pb-0">
        <Button asChild variant="secondary" size="sm" className="w-full"><Link href="/"><ArrowLeft /> Your carousels</Link></Button>
        <div role="tablist" className="flex rounded-lg border border-border p-0.5">
          {TABS.map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => useUi.setState({ tab: { tab: t, for: key } })} className={cn('flex-1 rounded-md py-1.5 text-sm font-medium capitalize transition-colors', tab === t ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-primary')}>{t}</button>
          ))}
        </div>
      </div>
      <ScrollArea className="min-h-0 flex-1"><div className="p-4">{tab === 'part' ? <PartTab /> : tab === 'add' ? <AddTab /> : <DesignTab />}</div></ScrollArea>
    </aside>
  );
}

function DesignTab() {
  const design = useCarousel((s) => s.view?.design);
  const brand = useCarousel((s) => s.loaded?.brand);
  const colors = useMemo(() => (design ? swatches(design).own : []), [design]);
  if (!design || !brand) return null;
  const fonts = resolveFonts(design.fonts, brand);
  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <Title>Colours</Title>
        <div className="flex flex-wrap gap-2">{colors.map((c) => <span key={c.value} title={`${c.name} ${c.color}`} className="size-8 rounded-lg border border-border" style={{ backgroundColor: c.color }} />)}</div>
      </section>
      <section className="space-y-3">
        <Title>Fonts</Title>
        <dl className="space-y-1.5 text-sm">
          {FONT_ROLES.map((r) => <div key={r} className="flex justify-between gap-3"><dt className="capitalize text-muted-foreground">{r}</dt><dd className="truncate">{fonts[r].family}</dd></div>)}
        </dl>
      </section>
      <p className="text-xs leading-relaxed text-muted-foreground">Select a text on the slide to change its font or colour. Changing them for the whole carousel comes later.</p>
    </div>
  );
}

const EDGES: [Edge, string, typeof MoveUp][] = [
  ['left', 'Left', AlignStartVertical], ['center', 'Centre', AlignCenterVertical], ['right', 'Right', AlignEndVertical],
  ['top', 'Top', AlignStartHorizontal], ['middle', 'Middle', AlignCenterHorizontal], ['bottom', 'Bottom', AlignEndHorizontal],
];
const ANCHORS: { value: Anchor; name: string; icon: React.ReactNode }[] = [
  { value: 'top', name: 'Grows down', icon: <MoveDown /> }, { value: 'middle', name: 'Grows both ways', icon: <FoldVertical /> }, { value: 'bottom', name: 'Grows up', icon: <MoveUp /> },
];
const FRAMES = [{ value: 'rect', name: 'Square' }, { value: 'rounded', name: 'Round' }, { value: 'oval', name: 'Oval' }, { value: 'arch', name: 'Arch' }] as const;

function PartTab() {
  const chosen = useCarousel((s) => s.chosen);
  return (
    <div className="space-y-6">
      {chosen.length ? <PartFields ids={chosen} /> : <p className="text-sm leading-relaxed text-muted-foreground">Click something on the slide to see where it is and how large it is.</p>}
      <section className="space-y-3">
        <Title>Layers</Title>
        <LayersList />
      </section>
    </div>
  );
}

function PartFields({ ids }: { ids: string[] }) {
  const frame = useLive((s) => s.frame);
  useLive((s) => s.drawn);
  useCarousel((s) => s.view?.design);
  if (!frame) return null;
  const id = ids.length === 1 ? ids[0]! : null;
  const node = nodeOf(id);
  const box = around(frame);
  const text = !!node && 'runs' in node && !!node.runs;
  const locked = ids.some(isPinned);
  const can = locked ? null : handlesOf(ids);
  const kind = id ? styleKind(id) : null;
  const look = kind === 'shape' || (text && kind === 'text') ? boxLook(id!) : null;
  return (
    <>
      <h2 className="truncate text-sm font-semibold">{nameAll(ids)}</h2>
      {locked ? <p className="text-xs text-muted-foreground">Locked: nothing changes it until it is unlocked.</p> : null}
      <section className="space-y-3">
        <Title>Place and size</Title>
        <div className="grid grid-cols-2 gap-3" key={ids.join()}>
          <NumberField label="X" value={box.x} disabled={locked} onValue={(x) => placeAt(ids, { x })} />
          <NumberField label="Y" value={box.y} disabled={locked} onValue={(y) => placeAt(ids, { y })} />
          <NumberField label="Width" value={frame.w} disabled={!can} onValue={(w) => sizeTo(ids, { w })} />
          <NumberField label="Height" value={frame.h} disabled={text || !can || (!can.corners && !can.sides.includes('y'))} onValue={(h) => sizeTo(ids, { h })} />
          {id && can?.turn ? <NumberField label="Angle" value={frame.angle} onValue={(a) => turnTo(id, a)} /> : null}
        </div>
        {text ? <p className="text-xs text-muted-foreground">The height follows from the words.</p> : null}
        {id && !locked && isShifted(id) ? <Button variant="secondary" size="sm" className="w-full" onClick={() => backToPlace(id)}>Back to its place</Button> : null}
      </section>
      {locked ? null : (
        <section className="space-y-2">
          <Title>{ids.length > 1 ? 'Align to each other' : 'Align to the slide'}</Title>
          <div className="flex flex-wrap gap-0.5">
            {EDGES.map(([edge, name, Icon]) => <Tool key={edge} label={`${name} edge`} onClick={() => align(ids, edge)}><Icon /></Tool>)}
            {ids.length > 2 ? (
              <>
                <Tool label="Spread side by side" onClick={() => spread(ids, 'x')}><AlignHorizontalSpaceAround /></Tool>
                <Tool label="Spread one below the other" onClick={() => spread(ids, 'y')}><AlignVerticalSpaceAround /></Tool>
              </>
            ) : null}
          </div>
        </section>
      )}
      {id && !locked && text && kind === 'text' && look ? (
        <section className="space-y-2">
          <Title>When words are added</Title>
          <Choice label="Anchor" value={(node as ElementNode).anchor ?? 'top'} options={ANCHORS} onValue={(a) => setField(id, 'anchor', a === 'top' ? undefined : a, 'Change anchor')} />
        </section>
      ) : null}
      {id && !locked && look && (kind === 'shape' || look.fill) ? (
        <section className="space-y-3">
          <Title>Box</Title>
          <Slide label="Space inside" min={0} max={160} value={Math.round(look.padding)} show={`${Math.round(look.padding)}`} onChange={(v) => setPadding(id, v)} />
          <Slide label="Round corners" min={0} max={look.radiusMax} value={Math.round(look.radius)} show={`${Math.round(look.radius)}`} onChange={(v) => setRadius(id, v)} />
        </section>
      ) : null}
      {id && !locked && kind === 'image' ? (
        <section className="space-y-3">
          <Title>Frame of the picture</Title>
          <Choice label="Frame" value={(node as ImageNode).frame.shape} options={FRAMES} onValue={(shape) => setField(id, 'frame.shape', shape, 'Change frame')} />
          <Slide label="Zoom" min={1} max={4} step={0.01} value={(node as ImageNode).zoom} show={`${Math.round((node as ImageNode).zoom * 100)}%`} onChange={(v) => setField(id, 'zoom', v, 'Zoom picture', true)} />
        </section>
      ) : null}
    </>
  );
}
