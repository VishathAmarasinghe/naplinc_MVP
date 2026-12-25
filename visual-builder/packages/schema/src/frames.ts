import { DECORATIONS } from './decorations.ts';

/** What a picture can stand in. The renderer draws them; the size of the part is always that of the whole frame. */
export const FRAME_SHAPES = ['rect', 'rounded', 'oval', 'arch', 'blob', 'flower', 'heart', 'hexagon', 'diamond', 'torn', 'polaroid', 'phone', 'laptop'] as const;
export type FrameShape = (typeof FRAME_SHAPES)[number];

/** A picture frame that waits for its picture. */
export const EMPTY_PICTURE = 'empty';

/** `w`, `h`: the size a new one is put on the page with. */
export type PictureFrame = { slug: string; name: string; shape: FrameShape; w: number; h: number };
export const PICTURE_FRAMES: PictureFrame[] = [
  { slug: 'square', name: 'Square', shape: 'rect', w: 480, h: 480 },
  { slug: 'rounded', name: 'Round corners', shape: 'rounded', w: 480, h: 600 },
  { slug: 'circle', name: 'Circle', shape: 'oval', w: 480, h: 480 },
  { slug: 'arch', name: 'Arch', shape: 'arch', w: 440, h: 580 },
  { slug: 'blob', name: 'Soft blob', shape: 'blob', w: 520, h: 520 },
  { slug: 'flower', name: 'Flower', shape: 'flower', w: 520, h: 520 },
  { slug: 'heart', name: 'Heart', shape: 'heart', w: 520, h: 468 },
  { slug: 'hexagon', name: 'Hexagon', shape: 'hexagon', w: 520, h: 450 },
  { slug: 'diamond', name: 'Diamond', shape: 'diamond', w: 520, h: 520 },
  { slug: 'torn', name: 'Torn paper', shape: 'torn', w: 560, h: 440 },
  { slug: 'polaroid', name: 'Instant photo', shape: 'polaroid', w: 440, h: 530 },
  { slug: 'phone', name: 'Phone', shape: 'phone', w: 360, h: 740 },
  { slug: 'laptop', name: 'Laptop', shape: 'laptop', w: 760, h: 480 },
];
/** In words, for every shape a picture can have. */
export const FRAME_NAMES: Record<FrameShape, string> = {
  rect: 'Square corners', rounded: 'Round corners', oval: 'Oval', arch: 'Arch', blob: 'Soft blob', flower: 'Flower', heart: 'Heart', hexagon: 'Hexagon', diamond: 'Diamond',
  torn: 'Torn paper', polaroid: 'Instant photo', phone: 'Phone', laptop: 'Laptop',
};

type Box = { x: number; y: number; w: number; h: number };
/** Where the picture itself stands in its frame: all of it, except in frames with an edge of their own. */
export function pictureArea({ w, h, shape }: { w: number; h: number; shape: FrameShape }): Box {
  const inset = (l: number, t: number, r: number, b: number): Box => ({ x: l, y: t, w: Math.max(1, w - l - r), h: Math.max(1, h - t - b) });
  // Shares of the shorter side, so that a frame stretched wide keeps an even edge.
  const s = Math.min(w, h);
  if (shape === 'polaroid') return inset(s * 0.055, s * 0.055, s * 0.055, s * 0.2);
  if (shape === 'phone') return inset(s * 0.045, s * 0.045, s * 0.045, s * 0.045);
  if (shape === 'laptop') return inset(w * 0.08 + s * 0.03, s * 0.03, w * 0.08 + s * 0.03, h * 0.07 + s * 0.03);
  return { x: 0, y: 0, w, h };
}

/** The outline of a torn sheet, in a square of 100. */
const TORN = (() => {
  const wave = [0, 2.6, 0.9, 3.4, 1.4, 2.9, 0.4, 3.1, 1.8, 0.7, 2.4, 1.1, 3.3, 0.6, 2.1, 1.5, 3, 0.3, 2.7, 1.2];
  const n = wave.length;
  const at = (i: number) => (i * 100) / n;
  const p = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  return `M${[
    ...wave.map((v, i) => p(at(i), v)), ...wave.map((v, i) => p(100 - v * 0.4, at(i))),
    ...wave.map((v, i) => p(100 - at(i), 100 - v)), ...wave.map((v, i) => p(v * 0.4, 100 - at(i))),
  ].join('L')}Z`;
})();
const drawn = (slug: string) => { const d = DECORATIONS.find((x) => x.slug === slug)!; return { w: d.w, h: d.h, d: d.d }; };
/** Shapes cut out with an outline; it stretches with the frame. */
export const FRAME_OUTLINES: Partial<Record<FrameShape, { w: number; h: number; d: string }>> = {
  blob: drawn('blob-soft'), flower: drawn('flower'), heart: drawn('heart'), hexagon: drawn('hexagon'), diamond: drawn('diamond'), torn: { w: 100, h: 100, d: TORN },
};

/** Several frames beside each other; places in shares of the room they get. */
export type PictureGrid = { slug: string; name: string; cells: [x: number, y: number, w: number, h: number][] };
export const PICTURE_GRIDS: PictureGrid[] = [
  { slug: 'two-columns', name: '2 side by side', cells: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]] },
  { slug: 'two-rows', name: '2 one below the other', cells: [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]] },
  { slug: 'three-columns', name: '3 side by side', cells: [[0, 0, 1 / 3, 1], [1 / 3, 0, 1 / 3, 1], [2 / 3, 0, 1 / 3, 1]] },
  { slug: 'one-and-two', name: '1 large, 2 small', cells: [[0, 0, 0.6, 1], [0.6, 0, 0.4, 0.5], [0.6, 0.5, 0.4, 0.5]] },
  { slug: 'four', name: '4 in a square', cells: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] },
  { slug: 'one-and-three', name: '1 large, 3 small', cells: [[0, 0, 1, 0.62], [0, 0.62, 1 / 3, 0.38], [1 / 3, 0.62, 1 / 3, 0.38], [2 / 3, 0.62, 1 / 3, 0.38]] },
];
/** The boxes of a grid in page pixels. */
export function gridBoxes(g: PictureGrid, room: Box, gap: number): Box[] {
  const [w, h] = [room.w + gap, room.h + gap];
  return g.cells.map(([x, y, cw, ch]) => ({ x: Math.round(room.x + x * w), y: Math.round(room.y + y * h), w: Math.round(cw * w - gap), h: Math.round(ch * h - gap) }));
}
