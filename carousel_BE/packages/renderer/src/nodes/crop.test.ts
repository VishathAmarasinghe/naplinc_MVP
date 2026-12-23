import { describe, expect, test } from 'vitest';
import { brand } from '../testkit.ts';
import { blurWarning, computeCrop, shapeCss } from './crop.ts';

const nat = { w: 2000, h: 1000 }, frame = { w: 1000, h: 1000 };

describe('computeCrop', () => {
  test('centre focus fills the frame', () => {
    expect(computeCrop(nat, frame, { x: 0.5, y: 0.5 }, 1)).toEqual({ imgW: 2000, imgH: 1000, left: -500, top: 0, sourcePxAcross: 1000 });
  });
  test('focus at the edges is clamped so the frame stays filled', () => {
    expect(computeCrop(nat, frame, { x: 0, y: 0.5 }, 1).left).toBe(0);
    expect(computeCrop(nat, frame, { x: 1, y: 0.5 }, 1).left).toBe(-1000);
  });
  test('zoom 2', () => {
    expect(computeCrop(nat, frame, { x: 0.5, y: 0.5 }, 2)).toEqual({ imgW: 4000, imgH: 2000, left: -1500, top: -500, sourcePxAcross: 500 });
  });
  test('values are rounded to 2 decimals', () => {
    const c = computeCrop({ w: 3000, h: 2000 }, { w: 952, h: 500 }, { x: 0.5, y: 0.4 }, 1.2);
    for (const v of Object.values(c)) expect(Math.round(v * 100) / 100).toBe(v);
  });
  test('flip mirrors focus', () => {
    expect(computeCrop(nat, frame, { x: 0.25, y: 0.5 }, 1, true).left).toBe(computeCrop(nat, frame, { x: 0.75, y: 0.5 }, 1).left);
  });
});

describe('blurWarning', () => {
  test('warns when the crop uses fewer source pixels than the frame', () => {
    expect(blurWarning(computeCrop(nat, frame, { x: 0.5, y: 0.5 }, 2), 1000)).toBe('May look blurry: only 500px for a 1000px frame');
  });
  test('no warning when there are enough pixels', () => {
    expect(blurWarning(computeCrop(nat, frame, { x: 0.5, y: 0.5 }, 1), 1000)).toBeNull();
  });
});

describe('shapeCss', () => {
  test('each shape', () => {
    expect(shapeCss('rect', { w: 952, h: 500 }, brand)).toBe('border-radius:0');
    expect(shapeCss('rounded', { w: 952, h: 500 }, brand)).toBe(`border-radius:${brand.radius.medium}px`);
    expect(shapeCss('oval', { w: 952, h: 500 }, brand)).toBe('border-radius:50%');
    expect(shapeCss('arch', { w: 952, h: 500 }, brand)).toBe('border-radius:476px 476px 0 0');
  });
});
