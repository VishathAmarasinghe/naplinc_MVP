'use client';

import { computeCrop } from '@vb/renderer';
import type { ImageNode } from '@vb/schema';
import { frameOf, turn, type Point } from './geometry';
import { begin } from './gestures';
import { kindOf } from './part';
import { livePart, refreshFrame } from './slides';
import { isPinned, nodeOf, select, useCarousel } from './store';

/** Moving a picture inside its frame. */

export const isPicture = (id: string | null): boolean => { const n = nodeOf(id); return !!n && kindOf(n) === 'image'; };

export function startCropping(id: string): void {
  if (!isPicture(id) || isPinned(id)) return;
  select(id);
  useCarousel.setState({ cropping: id });
}
export const stopCropping = (): void => { if (useCarousel.getState().cropping) useCarousel.setState({ cropping: null }); };

const naturalOf = (node: ImageNode) => { const a = useCarousel.getState().loaded?.assets[node.asset]; return a ? { w: a.width, h: a.height } : null; };
export function cropOf(node: ImageNode): ReturnType<typeof computeCrop> | null {
  const natural = naturalOf(node);
  return natural && computeCrop(natural, node.frame, node.focus, node.zoom, node.flip);
}

/** The point of the picture in the middle of the frame, when the picture stands `left, top` in it. */
export function focusAt(node: ImageNode, crop: { imgW: number; imgH: number }, left: number, top: number): Point {
  const inside = (v: number, frame: number, img: number) => Math.min(0, Math.max(frame - img, v));
  const x = (node.frame.w / 2 - inside(left, node.frame.w, crop.imgW)) / crop.imgW;
  const y = (node.frame.h / 2 - inside(top, node.frame.h, crop.imgH)) / crop.imgH;
  const r = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 10000) / 10000;
  return { x: r(node.flip ? 1 - x : x), y: r(y) };
}

export function startCropDrag(id: string): boolean {
  const part = livePart(id);
  const { pageId } = useCarousel.getState();
  const node = part?.node as ImageNode | undefined;
  const crop = node && cropOf(node);
  if (!part || !node || !crop || !pageId) return false;
  const { angle } = frameOf(part.el);
  begin({
    pageId, label: 'Move picture in its frame',
    step(d) {
      const by = turn(d, -angle);
      part.set('focus', focusAt(node, crop, crop.left + by.x, crop.top + by.y)).show();
      refreshFrame();
    },
    ops: () => part.ops(),
  }, 'crop');
  return true;
}
