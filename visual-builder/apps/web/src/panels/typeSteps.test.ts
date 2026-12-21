import { expect, test } from 'vitest';
import { loadBrand } from '@vb/schema';
import brandJson from '../../../../workspace/brand.json' with { type: 'json' };
import { nextSize, styleSizePx } from './typeSteps.ts';

const scale = loadBrand(brandJson).typeScale;

test('size steps up and down through the type scale', () => {
  expect(nextSize(72, scale, 'up', 'title', 22)).toBe(96);
  expect(nextSize(80, scale, 'up', 'title', 22)).toBe(96);
  expect(nextSize(80, scale, 'down', 'title', 22)).toBe(72);
  expect(nextSize(22, scale, 'down', 'body', 22)).toBeNull();
  // vb4 P1.7: the jumbo step (200px) is the top of the scale
  expect(nextSize(120, scale, 'up', 'title', 22)).toBe(200);
  expect(nextSize(200, scale, 'up', 'title', 22)).toBeNull();
});

test('body-like roles never go below the minimum; others may', () => {
  expect(nextSize(28, scale, 'down', 'caption', 28)).toBeNull();
  expect(nextSize(34, scale, 'down', 'source', 28)).toBe(28);
  expect(nextSize(28, scale, 'down', 'title', 28)).toBe(22);
  expect(nextSize(28, scale, 'down', undefined, 28)).toBe(22);
  expect(nextSize(10, scale, 'up', 'body', 22)).toBe(22);
});

test('styleSizePx reads px values and the computed size otherwise', () => {
  expect(styleSizePx('72px', 30)).toBe(72);
  expect(styleSizePx(undefined, 30)).toBe(30);
  expect(styleSizePx('var(--x)', 30)).toBe(30);
});
