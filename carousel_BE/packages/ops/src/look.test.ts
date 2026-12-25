import { describe, expect, test } from 'vitest';
import brandJson from '../../../workspace/brand.json' with { type: 'json' };
import { DesignSchema, loadBrand, newDesign, paletteTokens, type Design, type ElementNode, type Operation, type StyleSheet } from '@vb/schema';
import { comparable } from './testkit.ts';
import { alternateOf, alternateOps, apply, backgroundOps, copyNode, fixedColors, fontOps, paletteOps, planSlides, recolorOps, sheetAfter } from './index.ts';

const colors = { bg: '#FFFFFF', ink: '#111111', accent: '#5B4BDB' } as const;
const other = { bg: '#101418', ink: '#F2F5F7', accent: '#35D0A5' } as const;
const text = (id: string, style: Record<string, string>, more: Partial<ElementNode> = {}): ElementNode => ({ id, tag: 'p', style, runs: [{ text: id }], ...more });
function design(count = 5): Design {
  const base = newDesign(loadBrand(brandJson), 'carousel');
  return DesignSchema.parse({
    ...base, tokens: paletteTokens(colors), nextId: 200,
    pages: Array.from({ length: count }, (_, i) => ({
      id: `p${i + 1}`, background: [{ type: 'solid', color: '#FFFFFF' }],
      root: { id: `n${i * 10 + 1}`, tag: 'div', children: [
        text(`n${i * 10 + 2}`, { color: '#111111', background: '#5b4bdb', border: '2px solid #5B4BDB' }),
        text(`n${i * 10 + 3}`, { color: '#C0FFEE' }, { runs: [{ text: 'x', color: '#FFFFFF' }] }),
      ] },
    })),
  });
}
const user = (d: Design, ops: Operation[]) => { const r = apply(d, ops, { author: 'user' }); expect(r.skipped).toEqual([]); return r; };
const back = (r: ReturnType<typeof apply>) => apply(r.design, r.inverse, { author: 'user', autoLock: false }).design;

describe('changing the look', () => {
  test('fixed codes that are palette colours are connected; the use decides between names with one colour', () => {
    const r = user(design(), [{ op: 'connect' }]);
    const [a, b] = r.design.pages[0]!.root.children as [ElementNode, ElementNode];
    expect(a.style).toEqual({ color: 'var(--ink)', background: 'var(--accent)', border: '2px solid var(--accent)' });
    expect(b.runs![0]!.color).toBe('$on-accent');
    expect(b.style!.color).toBe('#C0FFEE');
    expect(r.design.pages[0]!.background).toEqual([{ type: 'solid', color: '$bg' }]);
    expect(fixedColors(r.design)).toEqual([{ color: '#C0FFEE', count: 5 }]);
    expect(a.locked).toBeUndefined();
    expect(back(r)).toEqual(design());
    expect(fixedColors(user(r.design, recolorOps(r.design, '#C0FFEE', '$accent')).design)).toEqual([]);
  });
  test('a palette for all slides, for one, and back', () => {
    const d = design();
    const all = user(d, paletteOps(d, 'dark', other, 'all'));
    expect(all.design.tokens.bg).toBe('#101418');
    const one = user(d, paletteOps(d, 'dark', other, { pageId: 'p2' }));
    expect(one.design.tokens).toEqual(d.tokens);
    expect(one.design.pages[1]!.tokens!.bg).toBe('#101418');
    // For all slides again: the single one follows.
    expect(user(one.design, paletteOps(one.design, 'dark', other, 'all')).design.pages[1]!.tokens).toBeUndefined();
    expect(comparable(back(one))).toEqual(comparable(d));
  });
  test('colours that are hard to read are taken when the user wants them', () => {
    const d = design();
    expect(user(d, paletteOps(d, 'yours', { ...other, ink: '#222222' }, 'all')).design.tokens.ink).toBe('#222222');
  });
  test('every second slide goes on alternating in new colours', () => {
    const d = user(design(), alternateOps(design(), 'accent')).design;
    expect(d.pages.map((p) => alternateOf(d, p))).toEqual([null, 'accent', null, 'accent', null]);
    const next = user(d, paletteOps(d, 'dark', other, 'all')).design;
    expect(next.pages.map((p) => alternateOf(next, p))).toEqual([null, 'accent', null, 'accent', null]);
    expect(next.pages[1]!.tokens!.bg).toBe('#35D0A5');
    expect(user(next, alternateOps(next, null)).design.pages.every((p) => !p.tokens)).toBe(true);
  });
  test('a font pair sets the four jobs', () => {
    const d = design();
    const pair = { heading: { family: 'Playfair Display', weight: 700 }, body: { family: 'Inter', weight: 400 } };
    expect(user(d, fontOps(d, pair, 'all')).design.fonts!.secondary!.family).toBe('Playfair Display');
    expect(user(d, fontOps(d, pair, { pageId: 'p1' })).design.pages[0]!.fonts!.body!.family).toBe('Inter');
  });
  test('a ground drawn on the box of the slide makes way for the new background', () => {
    const d = design();
    d.pages[0]!.root.style = { background: '$panel' };
    const r = user(d, backgroundOps(d, (l) => [...l, { type: 'pattern', pattern: 'grid', color: '$ink', opacity: 0.1 }], 'all'));
    expect(r.design.pages[0]!.background).toEqual([{ type: 'solid', color: '$panel' }, { type: 'pattern', pattern: 'grid', color: '$ink', opacity: 0.1 }]);
    expect(r.design.pages[0]!.root.style?.background).toBeUndefined();
  });
  test('the style sheet follows colours, fonts and a background that all its slides changed to', () => {
    const d = design();
    const sheet = { theme: d.theme, tokens: d.tokens, fonts: {}, backgrounds: [{ name: 'A', use: '', ink: 'ink', layers: [{ type: 'solid', color: '#FFFFFF' }] }] } as unknown as StyleSheet;
    const after = user(d, paletteOps(d, 'dark', other, 'all')).design;
    const next = sheetAfter(sheet, d, after)!;
    expect(next.tokens.bg).toBe('#101418');
    expect(next.backgrounds[0]!.layers).toEqual([{ type: 'solid', color: '$bg' }]);
    expect(sheetAfter(next, after, after)).toBeNull();
  });
});

describe('linked parts', () => {
  const linked = (d: Design, pages: string[]) => user(d, d.pages.filter((p) => pages.includes(p.id)).map((p): Operation => ({ op: 'insert', parentId: p.root.id, node: { id: `nx${p.id}`, tag: 'div', link: 'l1', style: { width: '10px' } } }))).design;
  const has = (d: Design) => d.pages.map((p) => p.root.children!.filter((c) => c.link === 'l1').length);
  test('a new slide gets what all inner slides have; a copy of a slide keeps the link; a pasted part does not', () => {
    const d = linked(design(), ['p2', 'p3', 'p4']);
    const add = planSlides(d, { op: 'add', afterId: 'p2', as: 'px1a' }, () => false);
    expect(add.ok && has(add.design)).toEqual([0, 1, 1, 1, 1, 0]);
    const some = linked(design(), ['p2', 'p3']);
    const none = planSlides(some, { op: 'add', afterId: 'p2', as: 'px1a' }, () => false);
    expect(none.ok && has(none.design)).toEqual([0, 1, 0, 1, 0, 0]);
    const copy = planSlides(some, { op: 'duplicate', pageId: 'p2', as: 'px1a' }, () => false);
    expect(copy.ok && has(copy.design)).toEqual([0, 1, 1, 1, 0, 0]);
    expect(copyNode(d.pages[1]!.root.children!.at(-1)!, 'nxnew').node.link).toBeUndefined();
  });
});
