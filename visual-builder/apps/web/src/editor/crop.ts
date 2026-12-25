import { computeCrop } from '@vb/renderer';
import { EMPTY_PICTURE, PICTURE_FRAMES, pictureArea, type FrameShape, type ImageNode } from '@vb/schema';
import { frameOf, turn, type Point } from './geometry.ts';
import { begin } from './gestures.ts';
import { kindOf } from './part.ts';
import { livePart, refreshFrame } from './slides.ts';
import { isPinned, nodeOf, select, useEditor } from './store.ts';

/** Moving a picture inside its frame. */

export const isPicture = (id: string | null): boolean => { const n = nodeOf(id); return !!n && kindOf(n) === 'image'; };

export function startCropping(id: string): void {
  if (!isPicture(id) || isPinned(id)) return;
  // Nothing to move yet: a frame that waits asks for its picture.
  if ((nodeOf(id) as ImageNode).asset === EMPTY_PICTURE) { void import('./menu.ts').then((m) => m.pickPictureFor(id)); return; }
  select(id);
  useEditor.setState({ cropping: id });
}
export const stopCropping = (): void => { if (useEditor.getState().cropping) useEditor.setState({ cropping: null }); };

const naturalOf = (node: ImageNode) => { const a = useEditor.getState().loaded?.assets[node.asset]; return a ? { w: a.width, h: a.height } : null; };
export function cropOf(node: ImageNode): ReturnType<typeof computeCrop> | null {
  const natural = naturalOf(node);
  return natural && computeCrop(natural, pictureArea(node.frame), node.focus, node.zoom, node.flip);
}

/** The point of the picture in the middle of the frame, when the picture stands `left, top` in it. */
export function focusAt(node: ImageNode, crop: { imgW: number; imgH: number }, left: number, top: number): Point {
  const inside = (v: number, frame: number, img: number) => Math.min(0, Math.max(frame - img, v));
  const area = pictureArea(node.frame);
  const x = (area.w / 2 - inside(left, area.w, crop.imgW)) / crop.imgW;
  const y = (area.h / 2 - inside(top, area.h, crop.imgH)) / crop.imgH;
  const r = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 10000) / 10000;
  return { x: r(node.flip ? 1 - x : x), y: r(y) };
}

export function startCropDrag(id: string): boolean {
  const part = livePart(id);
  const { pageId } = useEditor.getState();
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

const DEVICES: FrameShape[] = ['polaroid', 'phone', 'laptop'];
/** The frame with another shape. Corners go back to those of the shape; a device keeps its own proportions, inside the room the picture has now. */
export function reshaped(frame: ImageNode['frame'], shape: FrameShape): ImageNode['frame'] {
  const { radius: _old, ...rest } = frame;
  const ready = DEVICES.includes(shape) && PICTURE_FRAMES.find((f) => f.shape === shape);
  if (!ready) return { ...rest, shape };
  const k = Math.min(frame.w / ready.w, frame.h / ready.h);
  return { w: Math.round(ready.w * k), h: Math.round(ready.h * k), shape };
}
