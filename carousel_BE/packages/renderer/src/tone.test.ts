import { describe, expect, test } from 'vitest';
import { textTones, type BackgroundLayer, type Page } from '@vb/schema';
import { estimateBrightness, pageTextTone, toneVars } from './tone.ts';
import { brand, sample } from './testkit.ts';

const tokens = sample().tokens;
const assets = { a1: { width: 2000, height: 1000, brightness: 0.8 } };
const page = (background: BackgroundLayer[], textTone?: Page['textTone']): Page => ({
  id: 'p9', background, ...(textTone ? { textTone } : {}), root: { id: 'n90', tag: 'div' },
});
const photo: BackgroundLayer = { type: 'image', asset: 'a1', focus: { x: 0.5, y: 0.5 } };
const darken: BackgroundLayer = { type: 'overlay', color: '#000000', opacity: 0.55 };

describe('text tone', () => {
  test('image 0.8 + black overlay 0.55 -> light text', () => {
    expect(estimateBrightness([photo, darken], assets, tokens)).toBeCloseTo(0.36, 5);
    expect(pageTextTone(page([photo, darken], 'auto'), assets, tokens)).toBe('light');
  });

  test('image 0.8 without overlay -> dark text', () => {
    expect(pageTextTone(page([photo], 'auto'), assets, tokens)).toBe('dark');
  });

  test('no image layer -> null', () => {
    expect(pageTextTone(page([{ type: 'solid', color: '$bg' }], 'auto'), assets, tokens)).toBeNull();
    expect(pageTextTone(page([{ type: 'solid', color: '$bg' }]), assets, tokens)).toBeNull();
  });

  test('explicit page.textTone dark wins over auto', () => {
    expect(pageTextTone(page([photo, darken], 'dark'), assets, tokens)).toBe('dark');
    expect(pageTextTone(page([{ type: 'solid', color: '$bg' }], 'light'), assets, tokens)).toBe('light');
  });

  test('brightness: solid, gradient mean, dots ignored, token colours resolved', () => {
    expect(estimateBrightness([{ type: 'solid', color: '#FFFFFF' }], assets, tokens)).toBeCloseTo(1, 5);
    expect(estimateBrightness([{ type: 'gradient', angle: 0, from: '#FFFFFF', to: '#000000' }], assets, tokens)).toBeCloseTo(0.5, 5);
    expect(estimateBrightness([{ type: 'solid', color: '#FFFFFF' }, { type: 'dots', gap: 10, color: '#000000', opacity: 1 }], assets, tokens)).toBeCloseTo(1, 5);
    expect(estimateBrightness([{ type: 'solid', color: '$ink' }], assets, tokens)).toBeCloseTo(1, 5); // night ink is #FFFFFF
  });

  test('toneVars sets ink and ink-muted from the brand tones', () => {
    const t = textTones(brand);
    expect(toneVars('light', brand)).toBe(`--ink:${t.onDark.ink};--ink-muted:${t.onDark['ink-muted']}`);
    expect(toneVars('dark', brand)).toBe(`--ink:${t.onLight.ink};--ink-muted:${t.onLight['ink-muted']}`);
    expect(toneVars(null, brand)).toBe('');
  });
});
