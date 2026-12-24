import { expect, test } from 'vitest';
import { linesOf, snap } from './snap';

test('a part snaps to the nearest line within reach, and says which', () => {
  const lines = linesOf([{ x: 300, y: 900, w: 100, h: 50 }], { margin: 72, titleTop: 130 });
  const r = snap({ x: 75, y: 133, w: 200, h: 80 }, lines, 6);
  expect([r.dx, r.dy]).toEqual([-3, -3]);
  expect(r.guides.map((g) => [g.axis, g.at, g.kind])).toEqual([['x', 72, 'margin'], ['y', 130, 'margin']]);
  const edge = snap({ x: 304, y: 500, w: 200, h: 80 }, lines, 6);
  expect(edge.dx).toBe(-4);
  expect(edge.guides).toContainEqual({ axis: 'x', at: 300, from: 500, to: 950, kind: 'part' });
  expect(snap({ x: 85, y: 500, w: 33, h: 33 }, lines, 6)).toEqual({ dx: 0, dy: 0, guides: [] });
});

test('while stretching only the moving edge snaps', () => {
  const lines = linesOf([], null);
  expect(snap({ x: 66, y: 400, w: 947, h: 100 }, lines, 6, { x: [1], y: [] })).toMatchObject({ dx: 3, dy: 0 });
});
