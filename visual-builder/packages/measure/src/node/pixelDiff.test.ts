import { PNG } from 'pngjs';
import { expect, test } from 'vitest';
import { pixelDiff } from './pixelDiff.ts';

const make = (paint?: (png: PNG) => void) => {
  const png = new PNG({ width: 1080, height: 1350 });
  png.data.fill(255);
  paint?.(png);
  return PNG.sync.write(png);
};

test('pixelDiff of identical PNGs is 0; one changed 10x10 block is 100 pixels and 0.0069%', () => {
  const a = make();
  expect(pixelDiff(a, make()).diffPixels).toBe(0);
  expect(pixelDiff(a, make()).percent).toBe(0);
  const b = make((png) => {
    for (let y = 100; y < 110; y++) for (let x = 200; x < 210; x++) { const i = (y * 1080 + x) * 4; png.data[i] = 0; png.data[i + 1] = 0; png.data[i + 2] = 0; }
  });
  const d = pixelDiff(a, b);
  expect(d.diffPixels).toBe(100);
  expect(d.percent).toBe(0.0069);
  expect(PNG.sync.read(d.diffPng).width).toBe(1080);
});
