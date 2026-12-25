import { CANVAS, pictureArea, type ImageNode } from '@vb/schema';
import { Copy, Ellipsis, Group, Lock, LockOpen, RotateCw, Trash2, Ungroup } from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import { DropdownMenu, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { deleteParts, group, isGroup, setPinned, ungroup } from '../actions.ts';
import { duplicate } from '../copies.ts';
import { cropOf } from '../crop.ts';
import { around, type Frame } from '../geometry.ts';
import type { Entry } from '../menu.ts';
import type { Handles } from '../sizer.ts';
import { DEFAULT_MARGIN } from '../snap.ts';
import { isPinned, nodeOf, useEditor, useLive } from '../store.ts';
import { lookOf } from '../look.ts';
import { isDrawnText, stopTyping, typeDrawn } from '../typing.ts';
import { useUi } from '../ui.ts';
import { cn } from '@/lib/utils';
import { MenuEntries, openEntries } from './menu-entries.tsx';

const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
const SIDES = { x: [[-1, 0], [1, 0]], y: [[0, -1], [0, 1]] } as const;
const CURSORS = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'];

/** The cursor that points the way a handle goes, also on a turned part. */
function cursorFor(x: number, y: number, angle: number): string {
  const deg = (Math.atan2(y, x) * 180) / Math.PI + angle;
  return CURSORS[((Math.round(deg / 45) % 4) + 4) % 4]!;
}

/** Handles of a part smaller than this on the screen would cover it. */
const SMALL = 32;
/** Room the turn handle takes below a part, in screen pixels. */
const TURN_ROOM = 40;

function boxStyle(f: Frame, scale: number): React.CSSProperties {
  return { left: (f.cx - f.w / 2) * scale, top: (f.cy - f.h / 2) * scale, width: f.w * scale, height: f.h * scale, transform: f.angle ? `rotate(${f.angle}deg)` : undefined };
}

/** Everything drawn over the open page: what a click would select, the selected parts with their handles, and helping lines. */
export const Overlay = memo(function Overlay({ scale, handles }: { scale: number; handles: Handles | null }) {
  const frame = useLive((s) => s.frame);
  const frames = useLive((s) => s.frames);
  const hover = useLive((s) => s.hover);
  const item = useLive((s) => s.item);
  const guides = useLive((s) => s.guides);
  const gaps = useLive((s) => s.gaps);
  const marquee = useLive((s) => s.marquee);
  const busy = useLive((s) => s.busy);
  const ground = useEditor((s) => s.ground);
  const editing = useEditor((s) => s.editing);
  const cropping = useEditor((s) => s.cropping);
  const chosen = useEditor((s) => s.chosen);
  const margins = useUi((s) => s.margins);
  const margin = useEditor((s) => s.loaded?.sheet?.margin ?? DEFAULT_MARGIN);

  const [w, h] = frame ? [frame.w * scale, frame.h * scale] : [0, 0];
  const shown = handles && !editing && !cropping && !marquee && (!busy || busy === 'size' || busy === 'turn');
  const locked = chosen.some(isPinned);

  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      {margins ? <div data-margins className="absolute border border-dashed border-pink-500/70" style={{ inset: margin * scale }} /> : null}
      {ground ? <div data-ground className="absolute inset-0 outline-2 outline-primary" /> : null}
      {hover && !busy ? <div className="absolute border border-primary/70" style={boxStyle(hover, scale)} /> : null}

      {guides.map((g) => (
        <div
          key={`${g.axis}${g.at}${g.kind}`}
          data-guide={g.kind}
          className={cn('absolute', g.axis === 'x' ? 'w-0 border-l' : 'h-0 border-t', g.kind === 'part' ? 'border-dashed border-primary' : 'border-solid border-pink-500')}
          style={g.axis === 'x' ? { left: g.at * scale, top: g.from * scale, height: (g.to - g.from) * scale } : { top: g.at * scale, left: g.from * scale, width: (g.to - g.from) * scale }}
        />
      ))}
      {gaps.map((g) => (
        <div
          key={`${g.axis}${g.from}`}
          data-gap
          className={cn('absolute border-pink-500', g.axis === 'x' ? 'h-2 -translate-y-1 border-x' : 'w-2 -translate-x-1 border-y')}
          style={g.axis === 'x' ? { left: g.from * scale, width: (g.to - g.from) * scale, top: g.at * scale } : { top: g.from * scale, height: (g.to - g.from) * scale, left: g.at * scale }}
        >
          <span className={cn('absolute bg-pink-500', g.axis === 'x' ? 'inset-x-0 top-1/2 h-px' : 'inset-y-0 left-1/2 w-px')} />
        </div>
      ))}

      {item && !busy ? <div data-item className="absolute rounded-sm bg-primary/10 outline-2 outline-primary outline-dashed" style={{ left: item.x * scale, top: item.y * scale, width: item.w * scale, height: item.h * scale }} /> : null}
      {cropping ? <Ghost id={cropping} scale={scale} /> : null}
      {frames.length > 1 ? frames.map((f, i) => <div key={i} className="absolute outline-1 outline-primary/60" style={boxStyle(f, scale)} />) : null}
      {marquee ? <div data-marquee className="absolute border border-primary bg-primary/10" style={{ left: marquee.x * scale, top: marquee.y * scale, width: marquee.w * scale, height: marquee.h * scale }} /> : null}

      {frame ? (
        <div data-selection className={cn('absolute', editing ? 'outline-1 outline-primary/60' : 'outline-2 outline-primary', frames.length > 1 && 'outline-dashed', locked && 'outline-muted-foreground')} style={boxStyle(frame, scale)}>
          {shown ? (
            // Around a small part the handles stand further out, so that the part itself can be taken.
            <div className="absolute" style={{ inset: `${-Math.max(0, SMALL - h) / 2}px ${-Math.max(0, SMALL - w) / 2}px` }}>
              {(handles.corners ? CORNERS : []).map(([x, y]) => (
                <span
                  key={`${x}${y}`}
                  data-handle={`${x},${y}`}
                  className="pointer-events-auto absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary bg-white shadow-sm"
                  style={{ left: `${(x + 1) * 50}%`, top: `${(y + 1) * 50}%`, cursor: cursorFor(x, y, frame.angle) }}
                />
              ))}
              {handles.sides.filter((side) => (side === 'x' ? h : w) >= SMALL || !handles.corners).flatMap((side) => SIDES[side].map(([x, y]) => (
                <span
                  key={`${x}${y}`}
                  data-handle={`${x},${y}`}
                  className={cn('pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary bg-white shadow-sm', side === 'x' ? 'h-5 w-1.5' : 'h-1.5 w-5')}
                  style={{ left: `${(x + 1) * 50}%`, top: `${(y + 1) * 50}%`, cursor: cursorFor(x, y, frame.angle) }}
                />
              )))}
              {handles.turn ? (
                <span data-handle="turn" title="Turn (with Shift in steps of 15°)" className="pointer-events-auto absolute left-1/2 flex size-6 -translate-x-1/2 cursor-grab items-center justify-center rounded-full border border-border bg-white text-neutral-700 shadow-sm active:cursor-grabbing" style={{ top: `calc(100% + ${TURN_ROOM - 28}px)` }}>
                  <RotateCw className="pointer-events-none size-3.5" />
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {frame && busy === 'turn' ? (
        <span data-angle className="absolute -translate-x-1/2 rounded-md bg-foreground px-1.5 py-0.5 text-xs text-background tabular-nums" style={{ left: frame.cx * scale, top: frame.cy * scale }}>{Math.round(frame.angle)}°</span>
      ) : null}
      {frame && chosen.length && !busy && !editing && !cropping && !marquee ? <PartMenu frame={frame} scale={scale} chosen={chosen} turns={!!handles?.turn} /> : null}
      {frame && editing && isDrawnText(editing) ? <DrawnText key={editing} id={editing} frame={frame} scale={scale} /> : null}
    </div>
  );
});

/** The whole picture, faint, while it is moved inside its frame. */
function Ghost({ id, scale }: { id: string; scale: number }) {
  const frame = useLive((s) => s.frame);
  // While it is dragged the page itself is ahead of the saved design.
  const busy = useLive((s) => s.busy);
  const ctx = useEditor((s) => s.loaded?.ctx);
  const node = useEditor(() => nodeOf(id)) as ImageNode | null;
  const crop = node && cropOf(node);
  if (!frame || !crop || !ctx || busy) return null;
  const area = pictureArea(node.frame);
  return (
    <div className="absolute" style={boxStyle(frame, scale)}>
      <img
        src={ctx.assetUrl(node.asset)} alt="" data-ghost
        className="absolute max-w-none opacity-30"
        style={{ left: (area.x + crop.left) * scale, top: (area.y + crop.top) * scale, width: crop.imgW * scale, height: crop.imgH * scale, transform: node.flip ? 'scaleX(-1)' : undefined }}
      />
    </div>
  );
}

const button = 'flex size-7 items-center justify-center rounded-md hover:bg-primary/10 hover:text-primary [&_svg]:size-4';
/** Its height with the distance to the part. */
const MENU_ROOM = 44;

/** The small bar close to the part. */
function PartMenu({ frame, scale, chosen, turns }: { frame: Frame; scale: number; chosen: string[]; turns: boolean }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  // Locking and grouping change nothing that is drawn, only the design.
  useEditor((s) => s.view?.design);
  const box = around(frame);
  const above = box.y * scale - MENU_ROOM;
  const below = (box.y + box.h) * scale + (turns ? TURN_ROOM : 8);
  // Above the part; under it when there is no room, and at the lower edge of the page when the part is as high as the page.
  const top = above >= -8 ? above : Math.min(below, CANVAS.h * scale - MENU_ROOM);
  const left = Math.min(CANVAS.w * scale - 70, Math.max(70, (box.x + box.w / 2) * scale));
  const locked = chosen.some(isPinned);
  const together = isGroup(chosen);
  return (
    <div
      role="toolbar" aria-label="Part" data-part-menu
      className="pointer-events-auto absolute z-30 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border border-border bg-card p-0.5 text-foreground shadow-md"
      style={{ left, top }}
      onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} onPointerMove={(e) => e.stopPropagation()}
    >
      {chosen.length > 1 && !locked ? (
        <button type="button" className={cn(button, 'w-auto gap-1.5 px-2 text-xs font-medium')} onClick={() => (together ? ungroup(chosen) : group(chosen))}>{together ? <><Ungroup /> Ungroup</> : <><Group /> Group</>}</button>
      ) : null}
      <button type="button" className={button} title={locked ? 'Unlock' : 'Lock'} aria-label={locked ? 'Unlock' : 'Lock'} onClick={() => setPinned(chosen, !locked)}>{locked ? <LockOpen /> : <Lock />}</button>
      {locked ? null : (
        <>
          <button type="button" className={button} title="Duplicate (⌘D)" aria-label="Duplicate" onClick={() => duplicate(chosen)}><Copy /></button>
          <button type="button" className={button} title="Delete (⌫)" aria-label="Delete part" onClick={() => deleteParts(chosen)}><Trash2 /></button>
        </>
      )}
      <DropdownMenu onOpenChange={(open) => { if (open) setEntries(openEntries()); }}>
        <DropdownMenuTrigger className={button} title="More" aria-label="More"><Ellipsis /></DropdownMenuTrigger>
        <MenuEntries entries={entries} />
      </DropdownMenu>
    </div>
  );
}

/** Words in a drawing cannot take a cursor themselves: they are typed in a small box over them. */
function DrawnText({ id, frame, scale }: { id: string; frame: Frame; scale: number }) {
  const [text, setText] = useState(() => { const n = nodeOf(id); return n && 'runs' in n ? (n.runs ?? []).map((r) => r.text).join('') : ''; });
  const [look] = useState(() => lookOf(id));
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); input.current?.select(); }, []);
  const width = Math.max(120, frame.w * scale + 40);
  return (
    <input
      ref={input} aria-label="Words in the drawing" value={text}
      onChange={(e) => { setText(e.target.value); typeDrawn(id, e.target.value); }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); stopTyping(); } }}
      onBlur={() => { if (useEditor.getState().editing === id) stopTyping(); }}
      onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} onPointerMove={(e) => e.stopPropagation()}
      className="pointer-events-auto absolute z-30 -translate-x-1/2 -translate-y-1/2 rounded-md border border-primary bg-white px-2 py-1 text-center text-neutral-900 shadow-lg outline-none"
      style={{ left: frame.cx * scale, top: frame.cy * scale, width, fontFamily: look?.family ? `'${look.family}', sans-serif` : undefined, fontSize: Math.max(14, Math.min(48, frame.h * scale * 0.75)) }}
    />
  );
}
