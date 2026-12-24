import { PAGE_FOOTER_NAME, type Design, type Node, type Page } from '@vb/schema';
import { expect, test } from 'vitest';
import { apply } from './apply.ts';
import { copyNode } from './copy.ts';
import { planSlides, type SlideChange } from './slides.ts';
import { blank as make } from './testkit.ts';

/** Cover, two points, three steps, closing: every inner slide with a footer number, every step with its own. */
function carousel(): Design {
  const d = make();
  let n = 100;
  const text = (words: string, name = 'Text'): Node => ({ id: `n${n++}`, tag: 'p', name, runs: [{ text: words }] });
  const page = (i: number, step?: number): Page => ({
    id: `p${i}`, role: i === 1 ? 'cover' : i === 7 ? 'closing' : 'content', background: [{ type: 'solid', color: '$bg' }],
    root: { id: `n${n++}`, tag: 'div', children: [
      text(`Title ${i}`, 'Title'), ...(step ? [text(`Step ${step} of 3`, 'Step')] : []),
      ...(i > 1 && i < 7 ? [{ id: `n${n++}`, tag: 'div', name: PAGE_FOOTER_NAME, style: { position: 'absolute' }, children: [text(`0${i} / 07`, 'Number')] }] : []),
    ] },
  });
  return { ...d, format: { ...d.format, kind: 'carousel' }, claims: [], pages: [page(1), page(2), page(3), page(4, 1), page(5, 2), page(6, 3), page(7)], nextId: 500 };
}
const isStep = (id: string) => ['p4', 'p5', 'p6'].includes(id);
const wordsOf = (n: Node): string[] => ('runs' in n && Array.isArray(n.runs) ? [n.runs.map((r: { text: string }) => r.text).join('')] : 'children' in n ? ((n.children ?? []) as Node[]).flatMap(wordsOf) : []);
const shown = (d: Design) => d.pages.map((p) => wordsOf(p.root).slice(p.root.children![0]!.name === 'Title' ? 1 : 0).join(' | '));
const plan = (change: SlideChange, d = carousel()) => {
  const r = planSlides(d, change, isStep);
  if (!r.ok) return r.why;
  // What the plan says is what its operations do, and undoing them gives the same carousel.
  const out = apply(d, r.ops, { author: 'user' });
  expect(out.skipped).toEqual([]);
  expect(out.design).toEqual(r.design);
  const back = apply(out.design, out.inverse, { author: 'user', autoLock: false }).design;
  expect({ ...back, nextId: 0 }).toEqual({ ...d, nextId: 0 });
  return r;
};
const done = (change: SlideChange) => { const r = plan(change); if (typeof r === 'string') throw new Error(r); return r; };

test('moving a step renumbers its page and its step', () => {
  const { design, open } = done({ op: 'move', pageId: 'p6', to: 1 });
  expect(design.pages.map((p) => p.id)).toEqual(['p1', 'p6', 'p2', 'p3', 'p4', 'p5', 'p7']);
  expect(shown(design)).toEqual(['', 'Step 1 of 3 | 02 / 07', '03 / 07', '04 / 07', 'Step 2 of 3 | 05 / 07', 'Step 3 of 3 | 06 / 07', '']);
  expect(open).toBe('p6');
});

test('a copied step counts as a step and takes the next number', () => {
  const { design, open } = done({ op: 'duplicate', pageId: 'p4', as: 'pcopy1' });
  expect(shown(design)).toEqual(['', '02 / 08', '03 / 08', 'Step 1 of 4 | 04 / 08', 'Step 2 of 4 | 05 / 08', 'Step 3 of 4 | 06 / 08', 'Step 4 of 4 | 07 / 08', '']);
  expect(open).toBe('pcopy1');
});

test('an added slide has the background and footer of its neighbour and nothing else', () => {
  const { design } = done({ op: 'add', afterId: 'p2', as: 'pnew1' });
  const page = design.pages[2]!;
  expect(page).toMatchObject({ id: 'pnew1', role: 'content', background: [{ type: 'solid', color: '$bg' }] });
  expect(page.root.children!.map((c) => c.name)).toEqual([PAGE_FOOTER_NAME]);
  expect(shown(design)).toEqual(['', '02 / 08', '03 / 08', '04 / 08', 'Step 1 of 3 | 05 / 08', 'Step 2 of 3 | 06 / 08', 'Step 3 of 3 | 07 / 08', '']);
});

test('the cover stays first and the closing last', () => {
  expect(done({ op: 'add', afterId: 'p7', as: 'pnew1' }).design.pages.map((p) => p.id).slice(-2)).toEqual(['pnew1', 'p7']);
  const { design } = done({ op: 'duplicate', pageId: 'p7', as: 'pcopy1' });
  expect(design.pages.slice(-2).map((p) => [p.id, p.role])).toEqual([['pcopy1', 'content'], ['p7', 'closing']]);
  expect(done({ op: 'duplicate', pageId: 'p1', as: 'pcopy1' }).design.pages[1]).toMatchObject({ id: 'pcopy1', role: 'content' });
  expect(done({ op: 'move', pageId: 'p2', to: 9 }).design.pages.map((p) => p.id)).toEqual(['p1', 'p3', 'p4', 'p5', 'p6', 'p2', 'p7']);
  expect(plan({ op: 'delete', pageId: 'p1' })).toMatch(/cover/);
  expect(plan({ op: 'move', pageId: 'p7', to: 2 })).toMatch(/closing/);
});

test('deleting renumbers; four slides are the least and ten the most', () => {
  const { design, open } = done({ op: 'delete', pageId: 'p5' });
  expect(shown(design)).toEqual(['', '02 / 06', '03 / 06', 'Step 1 of 2 | 04 / 06', 'Step 2 of 2 | 05 / 06', '']);
  expect(open).toBe('p6');
  const four = { ...carousel(), pages: carousel().pages.filter((p) => ['p1', 'p2', 'p3', 'p7'].includes(p.id)) };
  expect(plan({ op: 'delete', pageId: 'p2' }, four)).toMatch(/at least 4/);
  let d = carousel();
  for (const as of ['pa1a', 'pb1b', 'pc1c']) { const r = planSlides(d, { op: 'duplicate', pageId: 'p2', as }, isStep); if (r.ok) d = r.design; }
  expect(d.pages).toHaveLength(10);
  expect(plan({ op: 'add', afterId: 'p2', as: 'pd1d' }, d)).toMatch(/at most 10/);
});

test('numbers put right by code lock nothing for the agent', () => {
  const { design } = done({ op: 'move', pageId: 'p3', to: 1 });
  expect(JSON.stringify(design)).not.toContain('"locked"');
});

test('a copied part has fresh ids, its claims and its inner links, and no lock', () => {
  const node: Node = { id: 'n1', tag: 'div', pinned: true, group: 'g', children: [{ id: 'n2', tag: 'p', runs: [{ text: '38%' }], locked: ['runs'] }, { id: 'n3', type: 'spacer', forId: 'n9', w: 1, h: 1 }] };
  const claim = (nodeId: string) => ({ nodeId, factIds: ['f1'], sentence: '38%', kind: 'factual' as const, status: 'supported' as const });
  expect(copyNode(node, 'nx1', [claim('n2'), claim('n8')])).toEqual({ node: { id: 'nx1', tag: 'div', children: [{ id: 'nx1n1', tag: 'p', runs: [{ text: '38%' }] }] }, claims: [claim('nx1n1')] });
});
