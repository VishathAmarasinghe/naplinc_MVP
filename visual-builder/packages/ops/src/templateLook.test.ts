import { alternateTokens, isGroundDrawing, loadBrand, newDesign, paletteTokens, type Design, type ElementNode, type TemplateLook } from '@vb/schema';
import { expect, test } from 'vitest';
import brandJson from '../../../workspace/brand.json' with { type: 'json' };
import { apply, templateLookOps } from './index.ts';

const drawing = (id: string): ElementNode => ({ id, tag: 'svg', name: 'Drawing', role: 'decoration', attrs: { viewBox: '0 0 10 10' }, style: { position: 'absolute', left: '0px', top: '0px', width: '1080px', height: '1350px' }, children: [] });
const font = (family: string) => ({ family, weight: 400 });
const look: TemplateLook = {
  slug: 'mine', name: 'Mine', colors: { bg: '#FFFFFF', ink: '#111111', accent: '#C02020' }, fonts: { heading: font('Lora'), secondary: font('Inter'), body: font('Inter'), accent: font('Lora') },
  grounds: { start: [{ color: 'bg', decorations: [drawing('a'), drawing('b')] }], middle: [{ color: 'bg', decorations: [] }, { color: 'accent', decorations: [drawing('c')] }], end: [{ color: 'accent', decorations: [] }] },
};
function deck(): Design {
  const d = newDesign(loadBrand(brandJson), 'carousel');
  return { ...d, pages: [1, 2, 3, 4].map((i) => ({ id: `p${i}`, background: [{ type: 'solid' as const, color: '$bg' as const }], root: { id: `r${i}`, tag: 'div', children: [{ id: `t${i}`, tag: 'p', runs: [{ text: `Words ${i}` }] }] } })), nextId: 90 };
}
let n = 0;
const opts = { newId: () => `nx${++n}` };
const run = (d: Design, scope: Parameters<typeof templateLookOps>[2], plain?: Set<string>) => {
  const out = apply(d, templateLookOps(d, look, scope, { ...opts, ...(plain ? { plain } : {}) }), { author: 'user' });
  expect(out.skipped).toEqual([]);
  return out;
};
const drawings = (d: Design) => d.pages.map((p) => (p.root.children ?? []).filter(isGroundDrawing).length);

test('the whole look: colours, fonts, the ground of each place, drawings at the very back; the words stay', () => {
  const { design } = run(deck(), 'all');
  expect(design).toMatchObject({ theme: 'mine', fonts: look.fonts, tokens: { bg: '#FFFFFF', accent: '#C02020' } });
  expect(drawings(design)).toEqual([2, 0, 1, 0]);
  const accent = alternateTokens(paletteTokens(look.colors), 'accent');
  expect(design.pages.map((p) => p.tokens ?? null)).toEqual([null, null, accent, accent]);
  expect(design.pages[0]!.root.style).toMatchObject({ 'z-index': '0' });
  expect(design.pages[0]!.root.children!.map((c) => (c as ElementNode).style?.['z-index'])).toEqual(['-1', '-1', undefined]);
  expect(design.pages.map((p) => p.root.children!.at(-1)!.id)).toEqual(['t1', 't2', 't3', 't4']);
});

test('a second time nothing is doubled, and undo brings the slides back', () => {
  const d = deck();
  const first = run(d, 'all');
  expect(drawings(run(first.design, 'all').design)).toEqual([2, 0, 1, 0]);
  const pages = apply(first.design, [...first.inverse], { author: 'user', autoLock: false }).design.pages;
  // A change by hand marks the part as the user's own.
  expect(JSON.parse(JSON.stringify(pages, (k, v: unknown) => (k === 'locked' ? undefined : v)))).toEqual(d.pages);
});

test('one slide only, and slides that take no drawing', () => {
  const d = deck();
  const one = run(d, { pageId: 'p3' }).design;
  expect([one.theme, one.tokens, one.fonts]).toEqual([d.theme, d.tokens, d.fonts]);
  expect([one.pages[0], one.pages[1], one.pages[3]]).toEqual([d.pages[0], d.pages[1], d.pages[3]]);
  expect(one.pages[2]).toMatchObject({ fonts: look.fonts, tokens: { bg: '#C02020' } });
  expect(drawings(run(d, 'all', new Set(['p1'])).design)).toEqual([0, 0, 1, 0]);
});
