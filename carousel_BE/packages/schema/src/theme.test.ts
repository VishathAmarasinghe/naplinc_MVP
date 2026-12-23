import { describe, expect, test } from 'vitest';
import brandJson from '../../../workspace/brand.json' with { type: 'json' };
import { contrastRatio, DesignFontsSchema, FONT_CATALOG, FONT_PAIRS, fontProblem, loadBrand, MIN_CONTRAST, PALETTES, paletteProblem, paletteTokens, resolveFonts, themeTokens } from './index.ts';

const brand = loadBrand(brandJson);

describe('palettes', () => {
  test('a palette gives every colour a brand theme has', () => {
    expect(Object.keys(paletteTokens(PALETTES[0]!.colors)).sort()).toEqual(Object.keys(themeTokens(brand, 'night')).sort());
  });

  test.each(PALETTES.map((p) => [p.slug, p] as const))('%s: all words can be read', (_slug, p) => {
    expect(paletteProblem(p.colors)).toBeNull();
    const t = paletteTokens(p.colors);
    for (const [fg, bg] of [['ink', 'bg'], ['ink-muted', 'bg'], ['ink', 'panel'], ['ink-muted', 'panel'], ['on-accent', 'accent'], ['on-accent2', 'accent2']]) {
      expect(contrastRatio(t[fg!]!, t[bg!]!), `${fg} on ${bg}`).toBeGreaterThanOrEqual(MIN_CONTRAST);
    }
  });

  test('white words on yellow are refused', () => {
    expect(paletteProblem({ bg: '#F4B94D', ink: '#FFFFFF', accent: '#2B54B6' })).toContain('1.8:1');
  });
});

describe('fonts', () => {
  test('every pair uses fonts and weights we host', () => {
    for (const p of FONT_PAIRS) for (const f of [p.heading, p.body]) expect(fontProblem(f), p.slug).toBeNull();
    expect(new Set(FONT_CATALOG.map((f) => f.family)).size).toBe(FONT_CATALOG.length);
  });

  test('a font we do not host, or a weight it lacks, is named as a problem', () => {
    expect(fontProblem({ family: 'Comic Sans', weight: 400 })).toContain('not available');
    expect(fontProblem({ family: 'DM Serif Display', weight: 700 })).toContain('has no weight 700');
  });

  test('secondary and accent fall back to the heading, heading and body to the brand', () => {
    const heading = { family: 'Lora', weight: 700 };
    expect(resolveFonts({ heading }, brand)).toEqual({ heading, secondary: heading, accent: heading, body: { family: 'Outfit', weight: 400 } });
    expect(resolveFonts(undefined, brand).heading).toEqual({ family: 'Outfit', weight: 700 });
  });

  test('a font name cannot carry CSS', () => {
    expect(DesignFontsSchema.safeParse({ body: { family: "X';}</style>", weight: 400 } }).success).toBe(false);
  });
});
