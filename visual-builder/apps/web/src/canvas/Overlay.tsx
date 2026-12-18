import type { PointerEvent as ReactPointerEvent } from 'react';
import { CANVAS } from '@vb/schema';
import type { Rect } from './bridge.ts';

export type Guide = { axis: 'x' | 'y'; at: number };
export type DropLine = { x: number; y: number; w: number; h: number };

type Props = {
  scale: number;
  selection: Rect | null;
  hover: Rect | null;
  drop?: DropLine | null;
  guides?: Guide[];
  /** Width handle on the right edge of a free node. */
  handle?: Rect | null;
  onHandleDown?: (e: ReactPointerEvent) => void;
  /** Label over the selection (the part's name). */
  label?: string;
};

const px = (r: Rect, s: number) => ({ left: r.x * s, top: r.y * s, width: r.w * s, height: r.h * s });

/** Boxes drawn over the iframe from page coordinates × scale. Draws only; it never takes clicks except on the handle. */
export function Overlay({ scale: s, selection, hover, drop, guides = [], handle, onHandleDown, label }: Props) {
  return (
    <div className="pointer-events-none absolute inset-0" data-testid="canvas-overlay">
      {hover && <div data-testid="hover-box" className="absolute border border-dashed border-sky-500" style={px(hover, s)} />}
      {selection && (
        <div data-testid="selection-box" className="absolute outline-2 outline-sky-600 outline" style={px(selection, s)}>
          {label && (
            <span className="absolute -top-5 left-0 rounded-sm bg-sky-600 px-1 text-[10px] leading-4 whitespace-nowrap text-white">{label}</span>
          )}
        </div>
      )}
      {drop && <div data-testid="drop-indicator" className="absolute bg-sky-600" style={px({ ...drop, w: Math.max(drop.w, 2 / s), h: Math.max(drop.h, 2 / s) }, s)} />}
      {guides.map((g, i) =>
        g.axis === 'x' ? (
          <div key={i} data-testid="snap-guide" className="absolute top-0 w-px bg-pink-500" style={{ left: g.at * s, height: CANVAS.h * s }} />
        ) : (
          <div key={i} data-testid="snap-guide" className="absolute left-0 h-px bg-pink-500" style={{ top: g.at * s, width: CANVAS.w * s }} />
        ),
      )}
      {handle && (
        <div
          data-testid="width-handle"
          aria-label="Width"
          className="pointer-events-auto absolute h-6 w-2.5 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize rounded-sm border border-sky-600 bg-white"
          style={{ left: (handle.x + handle.w) * s, top: (handle.y + handle.h / 2) * s }}
          onPointerDown={onHandleDown}
        />
      )}
    </div>
  );
}
