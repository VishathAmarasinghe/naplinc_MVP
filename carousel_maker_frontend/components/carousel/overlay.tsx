'use client';

import { memo } from 'react';
import type { Frame } from '@/lib/carousel/geometry';
import type { Handles } from '@/lib/carousel/sizer';
import { useLive } from '@/lib/carousel/store';
import { cn } from '@/lib/utils';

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

function boxStyle(f: Frame, scale: number): React.CSSProperties {
  return { left: (f.cx - f.w / 2) * scale, top: (f.cy - f.h / 2) * scale, width: f.w * scale, height: f.h * scale, transform: f.angle ? `rotate(${f.angle}deg)` : undefined };
}

/** Everything drawn over the open slide: what a click would select, the selected part with its handles, and helping lines. */
export const Overlay = memo(function Overlay({ scale, handles, typing }: { scale: number; handles: Handles | null; typing: boolean }) {
  const frame = useLive((s) => s.frame);
  const hover = useLive((s) => s.hover);
  const guides = useLive((s) => s.guides);
  const busy = useLive((s) => s.busy);

  const moving = busy === 'move' || busy === 'nudge';
  const [w, h] = frame ? [frame.w * scale, frame.h * scale] : [0, 0];
  const shown = handles && !moving && !typing;

  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      {hover && !busy ? <div className="absolute border border-primary/70" style={boxStyle(hover, scale)} /> : null}

      {guides.map((g) => (
        <div
          key={`${g.axis}${g.at}${g.kind}`}
          data-guide={g.kind}
          className={cn('absolute', g.axis === 'x' ? 'w-0 border-l' : 'h-0 border-t', g.kind === 'part' ? 'border-dashed border-primary' : 'border-solid border-pink-500')}
          style={g.axis === 'x' ? { left: g.at * scale, top: g.from * scale, height: (g.to - g.from) * scale } : { top: g.at * scale, left: g.from * scale, width: (g.to - g.from) * scale }}
        />
      ))}

      {frame ? (
        <div data-selection className={cn('absolute', typing ? 'outline-1 outline-primary/60' : 'outline-2 outline-primary')} style={boxStyle(frame, scale)}>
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
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
});
