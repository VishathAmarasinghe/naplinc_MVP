'use client';

import { type Anchor, type ElementNode, type ImageNode } from '@vb/schema';
import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceAround, AlignStartHorizontal, AlignStartVertical, AlignVerticalSpaceAround,
  FoldVertical, MoveDown, MoveUp,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { backToPlace, isShifted } from '@/lib/carousel/actions';
import { align, spread, type Edge } from '@/lib/carousel/align';
import { around } from '@/lib/carousel/geometry';
import { handlesOf, placeAt, sizeTo, turnTo } from '@/lib/carousel/gestures';
import { setField } from '@/lib/carousel/look';
import { isPinned, nodeOf, useCarousel, useLive } from '@/lib/carousel/store';
import { styleKind } from '@/lib/carousel/style';
import { boxLook, setPadding, setRadius } from '@/lib/carousel/surface';
import { Choice, NumberField, Slide, Title, Tool } from './fields';
import { OnSlides } from './on-slides';

const EDGES: [Edge, string, typeof MoveUp][] = [
  ['left', 'Left', AlignStartVertical], ['center', 'Centre', AlignCenterVertical], ['right', 'Right', AlignEndVertical],
  ['top', 'Top', AlignStartHorizontal], ['middle', 'Middle', AlignCenterHorizontal], ['bottom', 'Bottom', AlignEndHorizontal],
];
const ANCHORS: { value: Anchor; name: string; icon: React.ReactNode }[] = [
  { value: 'top', name: 'Grows down', icon: <MoveDown /> }, { value: 'middle', name: 'Grows both ways', icon: <FoldVertical /> }, { value: 'bottom', name: 'Grows up', icon: <MoveUp /> },
];
const FRAMES = [{ value: 'rect', name: 'Square' }, { value: 'rounded', name: 'Round' }, { value: 'oval', name: 'Oval' }, { value: 'arch', name: 'Arch' }] as const;

/** Where the selected parts are, how large they are, and how they stand to the slide. */
export function PositionPanel({ ids }: { ids: string[] }) {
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
          <div className="-mx-2 flex flex-wrap gap-0.5">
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
      {id && !locked ? <OnSlides id={id} /> : null}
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
