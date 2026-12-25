import { expect, test } from 'vitest';
import brandJson from '../../../workspace/brand.json' with { type: 'json' };
import { DesignSchema, loadBrand, newDesign, PAGE_FOOTER_NAME, type Design, type ElementNode, type StyleSheet } from '@vb/schema';
import { apply, cornerOps, cornersOf, lineOps, linesOf, sameJob } from './index.ts';
import { sheetSizesAfter } from './same.ts';

const text = (id: string, more: Partial<ElementNode> = {}): ElementNode => ({ id, tag: 'p', style: { 'font-size': '64px' }, runs: [{ text: id }], ...more });
const design = (): Design => DesignSchema.parse({
  ...newDesign(loadBrand(brandJson), 'carousel'), nextId: 900,
  pages: ['cover', 'content', 'content', 'closing'].map((role, i) => ({
    id: `p${i}`, role, background: [], root: { id: `r${i}`, tag: 'div', children: [
      text(`h${i}`, { role: 'headline' }),
      text(`x${i}`, { style: { 'font-size': '30px', 'border-radius': '12px' } }),
      { id: `b${i}`, tag: 'div', style: { border: '4px solid #111111', 'border-radius': i === 2 ? '24px 24px 0 0' : '24px' }, children: [text(`i${i}`, { role: 'body', style: { 'border-radius': '999px' } })] },
      { id: `s${i}`, tag: 'svg', children: [{ id: `l${i}`, tag: 'path', attrs: { 'stroke-width': '4', d: 'M0 0' } }] },
      { id: `f${i}`, tag: 'div', name: PAGE_FOOTER_NAME, children: [text(`n${i}`, { name: 'Handle' })] },
    ] },
  })),
});

test('texts of the same job on other slides; the title of the cover is a job of its own', () => {
  const d = design();
  expect(sameJob(d, 'h1')).toEqual({ name: 'slide titles', ids: ['h2', 'h3'] });
  expect(sameJob(d, 'h0')).toBeNull();
  expect(sameJob(d, 'n1')!.ids).toEqual(['n0', 'n2', 'n3']);
  // Without a job: those that look the same.
  expect(sameJob(d, 'x1')).toEqual({ name: 'texts that look like this', ids: ['x0', 'x2', 'x3'] });
  // A padlock keeps its text out.
  (d.pages[2]!.root.children as ElementNode[])[0]!.pinned = true;
  expect(sameJob(d, 'h1')!.ids).toEqual(['h3']);
});

test('corners and lines change on all slides together; pills, circles and square corners stay', () => {
  const d = design();
  expect([cornersOf(d), linesOf(d)]).toEqual([12, 4]);
  const after = apply(d, [...cornerOps(d, 6), ...lineOps(d, 8)], { author: 'user' });
  expect(after.skipped).toEqual([]);
  const kids = after.design.pages[2]!.root.children as ElementNode[];
  expect(kids[1]!.style!['border-radius']).toBe('6px');
  expect(kids[2]!.style).toMatchObject({ border: '8px solid #111111', 'border-radius': '12px 12px 0 0' });
  expect((kids[2]!.children![0] as ElementNode).style!['border-radius']).toBe('999px');
  expect((kids[3]!.children![0] as ElementNode).attrs!['stroke-width']).toBe('8');
  expect(cornerOps(d, 12)).toEqual([]);
});

test('the style sheet follows a size when all slides have it, and not one slide alone', () => {
  const sheet = { sizes: { coverTitle: 120, title: 64, item: 40, body: 34, label: 30, number: 100 }, corner: 24, line: 4 } as StyleSheet;
  const d = design();
  const size = (ids: string[]) => apply(d, ids.map((id) => ({ op: 'set' as const, id, path: 'style.font-size', value: '80px' })), { author: 'user' }).design;
  expect(sheetSizesAfter(sheet, d, size(['h1'])).sizes.title).toBe(64);
  expect(sheetSizesAfter(sheet, d, size(['h1', 'h2', 'h3'])).sizes).toMatchObject({ title: 80, coverTitle: 120 });
  expect(sheetSizesAfter(sheet, d, apply(d, cornerOps(d, 6), { author: 'user' }).design)).toMatchObject({ corner: 12, line: 4 });
});
