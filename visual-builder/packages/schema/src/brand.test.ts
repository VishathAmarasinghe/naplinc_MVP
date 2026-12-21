import { describe, expect, test } from 'vitest';
import brandJson from '../../../workspace/brand.json' with { type: 'json' };
import { BrandError, isPlaceholderBrand, loadBrand, textTones, themeTokens } from './brand.ts';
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

  test('textTones falls back when every theme is dark', () => {
    const j = raw();
    for (const name of Object.keys(j.themes)) j.themes[name] = { ...j.themes['night']! };
    const b = loadBrand(j);
    expect(textTones(b)).toEqual({
      onDark: { ink: '#FFFFFF', 'ink-muted': '#E6E6EE' },
      onLight: { ink: '#111111', 'ink-muted': '#444444' },
    });
  });

  test('themeTokens on an unknown theme throws', () => {
    expect(() => themeTokens(loadBrand(brandJson), 'sunset')).toThrow(/sunset/);
  });

  test('vb4 P1.7: a jumbo step for one number or a short statement, 200px unless the kit sets it', () => {
    expect(loadBrand(brandJson).typeScale.jumbo).toBe(200);
    const j = structuredClone(brandJson) as unknown as { typeScale: Record<string, number> };
    delete j.typeScale['jumbo'];
    expect(loadBrand(j).typeScale.jumbo).toBe(200);
    j.typeScale['jumbo'] = 240;
    expect(loadBrand(j).typeScale.jumbo).toBe(240);
  });

  test('vb4 P1.7: an accent theme: the page is the brand accent, text in its on-accent colour, and it passes the contrast pairs', () => {
    const b = loadBrand(brandJson);
    const night = themeTokens(b, 'night');
    const accent = themeTokens(b, 'accent');
    expect(accent['bg']).toBe(night['accent']);
    expect(accent['ink']).toBe(night['on-accent']);
    expect(Object.keys(accent).sort()).toEqual(Object.keys(night).sort());
    // the accent theme is not the dark or light reference for text tones
    expect(textTones(b).onLight.ink).toBe(themeTokens(b, 'light')['ink']);
  });

  test('vb4 P1.7: the placeholder brand name is recognised, so scored runs can refuse it', () => {
    expect(isPlaceholderBrand(loadBrand({ ...brandJson, name: 'Your brand', handle: '@yourname' }))).toBe(true);
    expect(isPlaceholderBrand(loadBrand({ ...brandJson, name: ' your Brand ' }))).toBe(true);
    expect(isPlaceholderBrand(loadBrand({ ...brandJson, name: 'Acme Studio', handle: '@acme' }))).toBe(false);
  });
});
