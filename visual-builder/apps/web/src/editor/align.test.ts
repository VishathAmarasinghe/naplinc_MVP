import { expect, test } from 'vitest';
import { evenly } from './align.ts';
import { focusAt } from './crop.ts';
import { target } from './layers.ts';

const box = (x: number, w = 100) => ({ x, y: 0, w, h: 100 });

test('spread evenly: the outer ones stay, the distances are equal, whatever the order and the sizes', () => {
  expect(evenly([box(0), box(500), box(120, 200)], 'x')).toEqual([0, 0, 80]);
  expect(evenly([box(0), box(110), box(150)], 'x')).toEqual([0, -35, 0]);
});

test('a step forward goes past the next part that is touched', () => {
  const order = [{ id: 'a', box: box(0) }, { id: 'b', box: box(900) }, { id: 'c', box: box(50) }, { id: 'd', box: box(20) }];
  expect(target(order, 'a', 'forward')).toBe(2);
  expect(target(order, 'a', 'front')).toBe(3);
  expect(target(order, 'b', 'backward')).toBe(0);
  expect(target(order, 'a', 'backward')).toBe(0);
  expect(target(order, 'd', 'forward')).toBe(3);
});

test('a picture dragged in its frame never leaves it empty, and is the right way round when flipped', () => {
  const node = { frame: { w: 100, h: 100, shape: 'rect' as const }, flip: false } as Parameters<typeof focusAt>[0];
  const crop = { imgW: 200, imgH: 100 };
  expect(focusAt(node, crop, -50, 0)).toEqual({ x: 0.5, y: 0.5 });
  expect(focusAt(node, crop, 40, 30)).toEqual({ x: 0.25, y: 0.5 });
  expect(focusAt({ ...node, flip: true }, crop, 0, 0)).toEqual({ x: 0.75, y: 0.5 });
});
