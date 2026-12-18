import type { RenderBBox } from "@/types/renderDocument";

export type BboxPercent = {
  left: string;
  top: string;
  width: string;
  height: string;
};

export function bboxToCanvasPercent(bbox: RenderBBox, canvasW: number, canvasH: number): BboxPercent {
  const pct = (x: number, total: number) => `${(x / total) * 100}%`;
  return {
    left: pct(bbox.x, canvasW),
    top: pct(bbox.y, canvasH),
    width: pct(bbox.width, canvasW),
    height: pct(bbox.height, canvasH),
  };
}

/** Position a child bbox relative to a frame bbox (for clipped frame children). */
export function bboxToFramePercent(child: RenderBBox, frame: RenderBBox): BboxPercent {
  return {
    left: `${((child.x - frame.x) / frame.width) * 100}%`,
    top: `${((child.y - frame.y) / frame.height) * 100}%`,
    width: `${(child.width / frame.width) * 100}%`,
    height: `${(child.height / frame.height) * 100}%`,
  };
}
