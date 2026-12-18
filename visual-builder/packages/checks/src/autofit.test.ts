import { describe, expect, test } from 'vitest';
import type { Design, ElementNode, PageMeasurement } from '@vb/schema';
import { autoFit } from './autofit.ts';
import { brand, node, page, sample } from './testkit.ts';

/** A page with a 600px-tall box holding a long text (n2) and a short one (n4); each line of text is its size × 1.2 tall. */
function fakeDesign(): Design {
  const d = sample();
  const root = d.pages[0]!.root;
  root.children = [
    { id: 'n2', tag: 'h1', name: 'Headline', style: { 'font-size': '72px' }, runs: [{ text: 'x' }] } as ElementNode,
    { id: 'n4', tag: 'p', name: 'Body', style: { 'font-size': '28px' }, runs: [{ text: 'y' }] } as ElementNode,
  ];
  return d;
}

const sizeOf = (d: Design, id: string) => parseFloat(((d.pages[0]!.root.children!.find((c) => c.id === id) as ElementNode).style!['font-size'] as string));

/** Lines: n2 needs 4 lines, n4 needs 6. Content height against a `limit`px frame. */
const measureWith = (limit: number) => async (d: Design): Promise<PageMeasurement> => {
  const h2 = sizeOf(d, 'n2'), h4 = sizeOf(d, 'n4');
  const content = (4 * h2 + 6 * h4) * 1.2;
  return page([
    node('n2', { name: 'Headline', fontSizePx: h2, minFontSizePx: h2, textLength: 120, clipped: { x: 0, y: Math.max(0, content - limit) } }),
    node('n4', { name: 'Body', fontSizePx: h4, minFontSizePx: h4, textLength: 40 }),
  ]);
};

describe('autoFit', () => {
  test('nothing to fix -> not-overflow and no ops', async () => {
    expect(await autoFit({ design: fakeDesign(), pageId: 'p1', brand, measure: measureWith(10_000) })).toEqual({ ops: [], result: 'not-overflow' });
  });

  test('one type-scale step down on the longest text fixes a small overflow', async () => {
    // (4×72 + 6×28)×1.2 = 547.2; at 56px: (224 + 168)×1.2 = 470.4
    const r = await autoFit({ design: fakeDesign(), pageId: 'p1', brand, measure: measureWith(500) });
    expect(r).toEqual({ result: 'fixed', ops: [{ op: 'set', id: 'n2', path: 'style.font-size', value: '56px' }] });
  });

  test('autoFit shrinks the longest text first and stops at 22px with split-needed', async () => {
    const seen: string[] = [];
    const measure = async (d: Design) => {
      seen.push(`${sizeOf(d, 'n2')}/${sizeOf(d, 'n4')}`);
      return measureWith(50)(d);
    };
    const r = await autoFit({ design: fakeDesign(), pageId: 'p1', brand, measure });
    expect(r.result).toBe('split-needed');
    expect(r.ops).toEqual([
      { op: 'set', id: 'n2', path: 'style.font-size', value: '22px' },
      { op: 'set', id: 'n4', path: 'style.font-size', value: '22px' },
    ]);
    // n2 goes first, a type-scale step and then 2px steps; n4 only once n2 is at 22.
    expect(seen.slice(0, 4)).toEqual(['72/28', '56/28', '54/28', '52/28']);
    expect(seen.indexOf('22/28')).toBeLessThan(seen.indexOf('22/22'));
  });

  test('maxSteps stops it early with what it managed', async () => {
    const r = await autoFit({ design: fakeDesign(), pageId: 'p1', brand, measure: measureWith(50), maxSteps: 2 });
    expect(r).toEqual({ result: 'split-needed', ops: [{ op: 'set', id: 'n2', path: 'style.font-size', value: '54px' }] });
  });
});
