import { describe, expect, test } from 'vitest';
import {
  ALL_PALETTES, ALTERNATES, alternateTokens, BackgroundLayerSchema, contrastRatio, DECORATIONS, GRADIENTS, MIN_CONTRAST, nearestReadable, PALETTE_GROUPS, paletteProblem, paletteTokens, PATTERNS, surprise,
} from './index.ts';

const reads = (t: Record<string, `#${string}`>, what: string) => {
  for (const [a, b] of [['ink', 'bg'], ['ink', 'panel'], ['ink-muted', 'bg'], ['ink-muted', 'panel']] as const) expect(contrastRatio(t[a]!, t[b]!), `${what}: ${a} on ${b}`).toBeGreaterThanOrEqual(MIN_CONTRAST);
  // Black or white on a middle tone cannot do better than this.
  for (const a of ['accent', 'accent2']) expect(contrastRatio(t[`on-${a}`]!, t[a]!), `${what}: on-${a}`).toBeGreaterThanOrEqual(4.3);
};

describe('what the editor offers', () => {
  test('about 60 palettes in nine groups, each with a name of its own', () => {
    expect(ALL_PALETTES).toHaveLength(60);
    expect(new Set(ALL_PALETTES.map((p) => p.slug)).size).toBe(60);
    for (const g of PALETTE_GROUPS) expect(ALL_PALETTES.filter((p) => p.group === g).length, g).toBeGreaterThanOrEqual(6);
  });
  test.each(ALL_PALETTES.map((p) => [p.slug, p] as const))('%s: words can be read, also on slides that alternate', (slug, p) => {
    expect(paletteProblem(p.colors)).toBeNull();
    const t = paletteTokens(p.colors);
    reads(t, slug);
    const tint = alternateTokens(t, 'tint');
    reads(tint, `${slug} tint`);
    expect(contrastRatio(alternateTokens(t, 'accent').ink!, t.accent!)).toBeGreaterThanOrEqual(4.3);
    for (const k of ALTERNATES) expect(alternateTokens(t, k).bg).not.toBe(t.bg);
  });
  test('a colour that is hard to read gets the nearest one that works', () => {
    expect(nearestReadable('#777777', '#FFFFFF')).not.toBe('#777777');
    for (const [c, on] of [['#AAAAAA', '#FFFFFF'], ['#444444', '#222222'], ['#FF0000', '#808080'], ['#123456', '#FFFFFF']] as const) expect(contrastRatio(nearestReadable(c, on), on)).toBeGreaterThanOrEqual(4.3);
    expect(nearestReadable('#123456', '#FFFFFF')).toBe('#123456');
  });
  test('patterns, gradients and decorations are valid and have names of their own', () => {
    for (const list of [PATTERNS, GRADIENTS, DECORATIONS]) expect(new Set(list.map((x) => x.slug)).size).toBe(list.length);
    expect(PATTERNS.length).toBeGreaterThanOrEqual(20);
    expect(DECORATIONS.length).toBeGreaterThanOrEqual(40);
    for (const g of GRADIENTS) expect(BackgroundLayerSchema.safeParse(g.layer).success, g.slug).toBe(true);
    for (const p of PATTERNS) expect(BackgroundLayerSchema.safeParse({ type: 'pattern', pattern: p.slug, color: '$ink', opacity: 0.1 }).success).toBe(true);
    for (const d of DECORATIONS) expect(d.d, d.slug).toMatch(/^M[-\d.a-zA-Z ]+$/);
  });
  test('a surprise is another palette than now', () => {
    for (let i = 0; i < 40; i++) expect(surprise(Math.random, { palette: 'dark-1' }).palette.slug).not.toBe('dark-1');
  });
});
