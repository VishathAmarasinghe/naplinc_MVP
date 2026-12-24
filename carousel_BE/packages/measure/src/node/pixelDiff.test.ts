import { PNG } from 'pngjs';
import { expect, test } from 'vitest';
import { contactSheet, pixelDiff } from './pixelDiff.ts';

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
});

test('a contact sheet: rows of scaled pictures on a plain ground, padded to the shape asked for', async () => {
  const plain = (v: number) => { const png = new PNG({ width: 1080, height: 1350 }); png.data.fill(v); return PNG.sync.write(png); };
  const sheet = PNG.sync.read(await contactSheet([plain(0), plain(100), plain(200)], { columns: 2, factor: 2, gap: 24, ground: 255 }));
  expect([sheet.width, sheet.height]).toEqual([2 * 540 + 3 * 24, 2 * 675 + 3 * 24]);
  const at = (png: PNG, x: number, y: number) => png.data[(y * png.width + x) * 4];
  expect([at(sheet, 5, 5), at(sheet, 100, 100), at(sheet, 700, 100), at(sheet, 100, 800), at(sheet, 700, 800)]).toEqual([255, 0, 100, 200, 255]);
  const card = PNG.sync.read(await contactSheet([plain(0), plain(100)], { columns: 2, factor: 2, gap: 24, aspect: 4 / 5 }));
  expect(card.width / card.height).toBeCloseTo(4 / 5, 2);
  expect([at(card, 100, 10), at(card, 100, Math.floor(card.height / 2))]).toEqual([255, 0]);
});
