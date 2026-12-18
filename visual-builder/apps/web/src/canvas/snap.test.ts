import { describe, expect, test } from 'vitest';
import { clampOnPage, GUIDES, snap, snapEdge } from './snap.ts';

describe('snap', () => {
  test('guides are the margins and centre lines', () => {
    expect(GUIDES).toEqual({ x: [64, 540, 1016], y: [64, 675, 1286] });
  });

  test('snap pulls a rect whose centre is 5px from 540 onto 540', () => {
    const r = snap({ x: 435, y: 300, w: 200, h: 100 });
    expect(r.x).toBe(440);
    expect(r.y).toBe(300);
  });

  test('snap does nothing at 9px', () => {
    const r = snap({ x: 431, y: 300, w: 200, h: 100 });
    expect(r).toEqual({ x: 431, y: 300, guides: [] });
  });

  test('snap reports the guides used', () => {
    // left edge 6px from the 64 margin; bottom edge 3px from 1286
    const r = snap({ x: 70, y: 1183, w: 300, h: 100 });
    expect(r).toEqual({ x: 64, y: 1186, guides: [{ axis: 'x', at: 64 }, { axis: 'y', at: 1286 }] });
  });

  test('the nearest edge wins when two are in range', () => {
    // right edge 2px from 1016, left edge 7px from... none; centre far
    expect(snap({ x: 914, y: 0, w: 100, h: 10 }, 8).x).toBe(916);
  });
});

describe('clampOnPage', () => {
  test('clampOnPage keeps 40px visible', () => {
    expect(clampOnPage({ x: 1070, y: 10, w: 300, h: 100 })).toEqual({ x: 1040, y: 10, w: 300, h: 100 });
    expect(clampOnPage({ x: -400, y: -400, w: 300, h: 100 })).toEqual({ x: -260, y: -60, w: 300, h: 100 });
    expect(clampOnPage({ x: 0, y: 1400, w: 300, h: 100 })).toEqual({ x: 0, y: 1310, w: 300, h: 100 });
  });
});

describe('snapEdge', () => {
  test('snaps a single edge to the nearest guide on its axis', () => {
    expect(snapEdge(1010, 'x')).toEqual({ at: 1016, guide: { axis: 'x', at: 1016 } });
    expect(snapEdge(1000, 'x')).toEqual({ at: 1000, guide: null });
  });
});
