import { describe, expect, test } from 'vitest';
import brandJson from '../../../workspace/brand.json' with { type: 'json' };
import { BrandError, loadBrand, textTones, themeTokens } from './brand.ts';
import { mix } from './color.ts';

const raw = () => structuredClone(brandJson) as unknown as { themes: Record<string, Record<string, string>>; defaultTheme: string };

describe('brand kit', () => {
  test('doc brand kit loads and keeps explicit variants', () => {
    const b = loadBrand(brandJson);
    expect(themeTokens(b, 'night')['accent-light']).toBe('#FFE3A1');
    expect(themeTokens(b, 'night')['accent-dark']).toBe('#C99A1C');
  });

  test('missing -dark/-light variants are derived', () => {
    const j = raw();
    delete j.themes['night']!['accent-dark'];
    const b = loadBrand(j);
    expect(themeTokens(b, 'night')['accent2-dark']).toBe(mix('#5B4BDB', '#000000', 0.25));
    expect(themeTokens(b, 'night')['accent2-light']).toBe(mix('#5B4BDB', '#FFFFFF', 0.6));
    expect(themeTokens(b, 'night')['accent-dark']).toBe(mix('#FFC94A', '#000000', 0.25));
    expect(themeTokens(b, 'light')['accent-dark']).toBe('#B83E1B');
  });

  test('contrast failure names theme and pair', () => {
    const j = raw();
    j.themes['light']!['ink-muted'] = '#BBBBBB';
    expect(() => loadBrand(j)).toThrow(BrandError);
    expect(() => loadBrand(j)).toThrow(/light: ink-muted on bg is 1\.\d+:1, needs 4\.5:1/);
  });

  test('token names must match across themes', () => {
    const j = raw();
    delete j.themes['light']!['on-accent2'];
    expect(() => loadBrand(j)).toThrow(/on-accent2/);
  });

  test('unknown default theme is rejected', () => {
    const j = raw();
    j.defaultTheme = 'sunset';
    expect(() => loadBrand(j)).toThrow(BrandError);
  });

  test('invalid shape throws BrandError', () => {
    expect(() => loadBrand({ name: 'x' })).toThrow(BrandError);
  });

  test('textTones picks night ink for onDark and light ink for onLight', () => {
    const b = loadBrand(brandJson);
    expect(textTones(b).onDark.ink).toBe('#FFFFFF');
    expect(textTones(b).onLight.ink).toBe('#17182B');
    expect(textTones(b).onDark['ink-muted']).toBe('#C9C5E8');
  });

  test('textTones falls back when both themes are dark', () => {
    const j = raw();
    j.themes['light'] = { ...j.themes['night']! };
    const b = loadBrand(j);
    expect(textTones(b)).toEqual({
      onDark: { ink: '#FFFFFF', 'ink-muted': '#E6E6EE' },
      onLight: { ink: '#111111', 'ink-muted': '#444444' },
    });
  });

  test('themeTokens on an unknown theme throws', () => {
    expect(() => themeTokens(loadBrand(brandJson), 'sunset')).toThrow(/sunset/);
  });
});
