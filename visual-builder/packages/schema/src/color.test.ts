import { describe, expect, test } from 'vitest';
import { contrastRatio, hexToRgb, isHex, mix, relativeLuminance, rgbToHex } from './color.ts';

describe('colour', () => {
  test('contrast ratios match WCAG', () => {
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
    expect(contrastRatio('#FFFFFF', '#777777')).toBeCloseTo(4.48, 2);
  });
  test('mix takes t as the share of b, rounded per channel', () => {
    expect(mix('#FFC94A', '#000000', 0.25)).toBe('#BF9738');
    expect(mix('#FFC94A', '#FFFFFF', 0.6)).toBe('#FFE9B7');
  });
  test('isHex accepts only 6-digit hex', () => {
    expect(isHex('#FFC94A')).toBe(true);
    expect(isHex('#ffc94a')).toBe(true);
    expect(isHex('#FFF')).toBe(false);
    expect(isHex('red')).toBe(false);
  });
  test('hex and rgb round-trip in uppercase', () => {
    expect(hexToRgb('#ffc94a')).toEqual({ r: 255, g: 201, b: 74 });
    expect(rgbToHex({ r: 255, g: 201, b: 74 })).toBe('#FFC94A');
  });
  test('relative luminance of white is 1 and black 0', () => {
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1, 6);
    expect(relativeLuminance('#000000')).toBe(0);
  });
});
