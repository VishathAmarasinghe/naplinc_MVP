import { expect, test } from 'vitest';
import { linesOf, snap } from './snap.ts';

test('a part snaps to the nearest line within reach, and says which', () => {
  const lines = linesOf([{ x: 300, y: 900, w: 100, h: 50 }], { margin: 72, titleTop: 130 });
  const r = snap({ x: 75, y: 133, w: 200, h: 80 }, lines, 6);
  expect([r.dx, r.dy]).toEqual([-3, -3]);
  expect(r.guides.map((g) => [g.axis, g.at, g.kind])).toEqual([['x', 72, 'margin'], ['y', 130, 'margin']]);
  const edge = snap({ x: 304, y: 500, w: 200, h: 80 }, lines, 6);
  expect(edge.dx).toBe(-4);
  expect(edge.guides).toContainEqual({ axis: 'x', at: 300, from: 500, to: 950, kind: 'part' });
  expect(snap({ x: 85, y: 500, w: 33, h: 33 }, lines, 6)).toEqual({ dx: 0, dy: 0, guides: [], gaps: [] });
});

test('while stretching only the moving edge snaps', () => {
  const lines = linesOf([], null);
  expect(snap({ x: 66, y: 400, w: 947, h: 100 }, lines, 6, { x: [1], y: [] })).toMatchObject({ dx: 3, dy: 0 });
});

test('a moving part takes the distance its neighbours have, or stands in the middle of two', () => {
  const row = [{ x: 100, y: 500, w: 100, h: 100 }, { x: 237, y: 500, w: 100, h: 100 }];
  const lines = linesOf(row, null);
  const next = snap({ x: 371, y: 720, w: 90, h: 100 }, { ...lines, y: [] }, 6);
  expect(next.gaps).toEqual([]); // not in the same row
  const r = snap({ x: 371, y: 503, w: 91, h: 91 }, { ...lines, y: [] }, 6);
  expect(r.dx).toBe(3);
  expect(r.gaps.map((g) => [g.axis, g.from, g.to])).toEqual([['x', 200, 237], ['x', 337, 374]]);
  const wide = linesOf([{ x: 100, y: 500, w: 100, h: 100 }, { x: 613, y: 500, w: 100, h: 100 }], null);
  const mid = snap({ x: 354, y: 500, w: 111, h: 91 }, { ...wide, y: [] }, 6);
  expect(mid.dx).toBe(-3);
  expect(mid.gaps).toHaveLength(2);
});
