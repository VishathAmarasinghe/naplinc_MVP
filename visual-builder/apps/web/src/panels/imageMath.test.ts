import { describe, expect, test } from 'vitest';
import { computeCrop } from '@vb/renderer';
import { cropBox, dragFocus, frameForRatio } from './imageMath.ts';

describe('dragFocus', () => {
  const crop = { imgW: 2000, imgH: 1000, left: 0, top: 0, sourcePxAcross: 500 };

  test('dragFocus moves focus opposite to drag and clamps', () => {
    expect(dragFocus(crop, { x: 0.5, y: 0.5 }, 200, 100, false)).toEqual({ x: 0.4, y: 0.4 });
    expect(dragFocus(crop, { x: 0.5, y: 0.5 }, -5000, -5000, false)).toEqual({ x: 1, y: 1 });
    expect(dragFocus(crop, { x: 0.1, y: 0.9 }, 400, -400, false)).toEqual({ x: 0, y: 1 });
  });

  test('a flipped picture moves the other way on x', () => {
    expect(dragFocus(crop, { x: 0.5, y: 0.5 }, 200, 0, true)).toEqual({ x: 0.6, y: 0.5 });
  });
});

describe('frameForRatio', () => {
  test('frameForRatio 952 16:9 -> 952x536', () => {
    expect(frameForRatio(952, '16:9')).toEqual({ w: 952, h: 536 });
    expect(frameForRatio(952, '1:1')).toEqual({ w: 952, h: 952 });
    expect(frameForRatio(800, '4:5')).toEqual({ w: 800, h: 1000 });
  });
});

describe('cropBox', () => {
  test('cropBox at zoom 2 centred is the middle half', () => {
    const frame = { w: 500, h: 500 };
    const crop = computeCrop({ w: 1000, h: 1000 }, frame, { x: 0.5, y: 0.5 }, 2);
    expect(cropBox(crop, frame)).toEqual({ x: 0.25, y: 0.25, w: 0.5, h: 0.5 });
  });

  test('at zoom 1 a wide picture in a square frame shows its middle third', () => {
    const frame = { w: 300, h: 300 };
    const crop = computeCrop({ w: 900, h: 300 }, frame, { x: 0.5, y: 0.5 }, 1);
    expect(cropBox(crop, frame)).toEqual({ x: 1 / 3, y: 0, w: 1 / 3, h: 1 });
  });
});
