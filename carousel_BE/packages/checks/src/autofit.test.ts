import { describe, expect, test } from 'vitest';
import type { Design, ElementNode, PageMeasurement } from '@vb/schema';
import { autoFit, fitIssues } from './autofit.ts';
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

/** The footer code draws on a classic page (the root's child "Footer"), which keeps the footer zone. */
const codeFooter = () => node('n90', { kind: 'element', name: 'Footer', box: { x: 64, y: 1240, w: 952, h: 46 } });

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

  test('goes down the type scale one step at a time to 22px; when that does not clear the problem nothing is changed', async () => {
    const seen: string[] = [];
    const measure = async (d: Design) => {
      seen.push(`${sizeOf(d, 'n2')}/${sizeOf(d, 'n4')}`);
      return measureWith(50)(d);
    };
    const r = await autoFit({ design: fakeDesign(), pageId: 'p1', brand, measure });
    expect(r).toEqual({ result: 'split-needed', ops: [] });
    // The cut-off headline alone first; then, from the saved sizes again, the whole page.
    expect(seen.slice(0, 7)).toEqual(['72/28', '56/28', '44/28', '34/28', '28/28', '22/28', '56/28']);
    expect(seen.at(-1)).toBe('22/22');
  });

  /** A long headline that fits, and a short caption cut off in a 40px box: the case where the headline was shrunk for nothing. */
  const captionCut = async (d: Design) => {
    const h2 = sizeOf(d, 'n2'), h4 = sizeOf(d, 'n4');
    return page([
      node('n2', { name: 'Headline', fontSizePx: h2, minFontSizePx: h2, textLength: 120 }),
      node('n4', { name: 'Caption', fontSizePx: h4, minFontSizePx: h4, textLength: 40, clipped: { x: 0, y: Math.max(0, 2 * h4 * 1.2 - 54) } }),
    ]);
  };

  test('shrinks the text the warning names, not the longest text on the page, and only its size', async () => {
    const r = await autoFit({ design: fakeDesign(), pageId: 'p1', brand, measure: captionCut, target: 'overflow:p1:n4' });
    expect(r).toEqual({ result: 'fixed', ops: [{ op: 'set', id: 'n4', path: 'style.font-size', value: '22px' }] });
  });

  test('with two problems, the one clicked is the one worked on and re-checked', async () => {
    const both = async (d: Design) => {
      const m = await captionCut(d);
      m.nodes.find((n) => n.id === 'n2')!.clipped = { x: 0, y: 500 };
      return m;
    };
    const r = await autoFit({ design: fakeDesign(), pageId: 'p1', brand, measure: both, target: 'overflow:p1:n4' });
    expect(r).toEqual({ result: 'fixed', ops: [{ op: 'set', id: 'n4', path: 'style.font-size', value: '22px' }] });
    expect(await autoFit({ design: fakeDesign(), pageId: 'p1', brand, measure: both, target: 'overflow:p1:n99' })).toEqual({ ops: [], result: 'not-overflow' });
  });

  test('a part pushed past the bottom edge: its own text cannot clear it, so the longest text on the page shrinks and its own size is kept', async () => {
    // n4 (short body) is pushed off the page by the long headline n2 above it.
    const measure = async (d: Design) => {
      const h2 = sizeOf(d, 'n2'), h4 = sizeOf(d, 'n4');
      const bottom = 64 + 4 * h2 * 1.2 + 6 * h4 * 1.2 + 820;
      return page([
        node('n2', { name: 'Headline', fontSizePx: h2, minFontSizePx: h2, textLength: 120, box: { x: 64, y: 64, w: 952, h: 4 * h2 * 1.2 } }),
        node('n4', { name: 'Body', fontSizePx: h4, minFontSizePx: h4, textLength: 40, box: { x: 64, y: bottom - 6 * h4 * 1.2, w: 952, h: 6 * h4 * 1.2 } }),
        codeFooter(),
      ]);
    };
    // bottom = 64 + 4.8·h + 1021.6: 1431.2 at 72px, 1354.4 at 56px, … clear of the footer zone (y 1206) at 22px (1191.2); n4 at 22px alone leaves 1387.9
    const r = await autoFit({ design: fakeDesign(), pageId: 'p1', brand, measure });
    expect(r).toEqual({ result: 'fixed', ops: [{ op: 'set', id: 'n2', path: 'style.font-size', value: '22px' }] });
  });

  test('text in the footer zone (below y 1206, above the margin) is too much content too', async () => {
    const measure = async (d: Design) => {
      const h2 = sizeOf(d, 'n2');
      return page([
        node('n2', { name: 'Headline', fontSizePx: h2, minFontSizePx: h2, textLength: 120, box: { x: 64, y: 64, w: 952, h: 4 * h2 * 1.2 } }),
        // bottom = 64 + 4.8·h + 860: 1269.6 at 72px (in the footer zone y 1206–1286, inside the margin), 1192.8 at 56px
        node('n4', { name: 'Body', fontSizePx: 28, minFontSizePx: 28, textLength: 40, box: { x: 64, y: 64 + 4 * h2 * 1.2 + 820, w: 952, h: 40 } }),
        codeFooter(),
      ]);
    };
    const r = await autoFit({ design: fakeDesign(), pageId: 'p1', brand, measure });
    expect(r).toEqual({ result: 'fixed', ops: [{ op: 'set', id: 'n2', path: 'style.font-size', value: '56px' }] });
  });

  test('a free part past a side margin is not a fit problem', async () => {
    const m = page([node('n2', { free: true, kind: 'element', name: 'Badge', box: { x: 20, y: 300, w: 100, h: 40 } })]);
    expect(fitIssues(m)).toEqual([]);
  });

  test('a free part past the page edge is not a fit problem', async () => {
    const m = page([node('n10', { free: true, name: 'Source', box: { x: 313, y: 1286, w: 952, h: 38 } })]);
    expect(fitIssues(m)).toEqual([]);
  });

  test('free text cut off by its own frame is still a fit problem', async () => {
    const m = page([node('n10', { free: true, name: 'Note', clipped: { x: 0, y: 30 } })]);
    expect(fitIssues(m).map((i) => i.message)).toEqual(['Note text is cut off by 30px']);
  });

  test('maxSteps stops it early, and a page left unfixed is not changed', async () => {
    const r = await autoFit({ design: fakeDesign(), pageId: 'p1', brand, measure: measureWith(50), maxSteps: 2 });
    expect(r).toEqual({ result: 'split-needed', ops: [] });
  });
});
