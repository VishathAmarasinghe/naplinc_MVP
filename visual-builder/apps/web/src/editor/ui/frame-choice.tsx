import { FRAME_NAMES, FRAME_OUTLINES, FRAME_SHAPES, pictureArea, type FrameShape, type ImageNode } from '@vb/schema';
import { cn } from '@/lib/utils';
import { reshaped } from '../crop.ts';
import { setField } from '../look.ts';

/** A small drawing of a frame, in the colour of the text around it. */
export function FramePicture({ shape, w, h }: { shape: FrameShape; w: number; h: number }) {
  const o = FRAME_OUTLINES[shape];
  const a = pictureArea({ shape, w, h });
  const s = Math.min(w, h);
  return (
    <svg viewBox={`${-w * 0.04} ${-h * 0.04} ${w * 1.08} ${h * 1.08}`} className="size-full" fill="currentColor" aria-hidden>
      {o ? <svg width={w} height={h} viewBox={`0 0 ${o.w} ${o.h}`} preserveAspectRatio="none"><path d={o.d} /></svg>
        : shape === 'oval' ? <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} />
          : shape === 'arch' ? <path d={`M0 ${h}V${w / 2}A${w / 2} ${w / 2} 0 0 1 ${w} ${w / 2}V${h}Z`} />
            : shape === 'rect' || shape === 'rounded' ? <rect width={w} height={h} rx={shape === 'rounded' ? s * 0.1 : 0} />
              : (
                <>
                  {shape === 'laptop' ? <><rect x={w * 0.08} width={w * 0.84} height={h * 0.93} rx={s * 0.045} opacity={0.45} /><rect y={h * 0.93} width={w} height={h * 0.07} rx={s * 0.03} opacity={0.45} /></> : <rect width={w} height={h} rx={shape === 'phone' ? s * 0.15 : 0} opacity={0.45} />}
                  <rect x={a.x} y={a.y} width={a.w} height={a.h} rx={shape === 'phone' ? s * 0.108 : 0} />
                </>
              )}
    </svg>
  );
}

/** Every shape a picture can stand in. */
export function FrameChoice({ id, node }: { id: string; node: ImageNode }) {
  return (
    <div role="radiogroup" aria-label="Shape" className="grid grid-cols-7 gap-1">
      {FRAME_SHAPES.map((shape) => (
        <button
          key={shape} type="button" role="radio" aria-checked={node.frame.shape === shape} aria-label={FRAME_NAMES[shape]} title={FRAME_NAMES[shape]} onClick={() => { if (shape !== node.frame.shape) setField(id, 'frame', reshaped(node.frame, shape), 'Change frame'); }}
          className={cn('aspect-square rounded-md border border-border p-1.5 text-muted-foreground hover:border-primary', node.frame.shape === shape && 'bg-primary/15 text-primary ring-2 ring-primary')}
        ><FramePicture shape={shape} {...(shape === 'phone' ? { w: 50, h: 100 } : shape === 'laptop' ? { w: 110, h: 72 } : shape === 'polaroid' ? { w: 84, h: 100 } : { w: 100, h: 100 })} /></button>
      ))}
    </div>
  );
}
