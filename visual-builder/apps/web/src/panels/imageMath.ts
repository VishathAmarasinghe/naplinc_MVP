import type { Crop } from '@vb/renderer';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const r4 = (v: number) => Math.round(v * 10000) / 10000;

/** Dragging the picture by (dx, dy) page px moves the focus the other way, in fractions of the scaled picture. */
export function dragFocus(crop: Crop, focus: { x: number; y: number }, dx: number, dy: number, flip: boolean): { x: number; y: number } {
  return {
    x: r4(clamp01(focus.x - (flip ? -dx : dx) / crop.imgW)),
    y: r4(clamp01(focus.y - dy / crop.imgH)),
  };
}

export type Ratio = '4:5' | '1:1' | '16:9';

/** Frame of width `w` with the ratio's height. */
export function frameForRatio(w: number, ratio: Ratio): { w: number; h: number } {
  const h = ratio === '4:5' ? (w * 5) / 4 : ratio === '1:1' ? w : (w * 9) / 16;
  return { w, h: Math.round(h) };
}

/** The part of the original that shows in the frame, as fractions of the original. */
export function cropBox(crop: Crop, frame: { w: number; h: number }): { x: number; y: number; w: number; h: number } {
  return { x: -crop.left / crop.imgW + 0, y: -crop.top / crop.imgH + 0, w: frame.w / crop.imgW, h: frame.h / crop.imgH }; // + 0 turns -0 into 0
}
