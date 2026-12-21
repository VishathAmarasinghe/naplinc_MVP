import { describe, expect, test } from 'vitest';
import { checkAlignment, checkSquashed, checkTypeScale, checkWidows, runDesignChecks } from './design.ts';
import { brand, node, page, sample } from './testkit.ts';

describe('design checks', () => {
  test('checkSquashed flags a 0px-high underline as an error and ignores spacers', () => {
    const m = page([
      node('n7', { name: 'Underline', kind: 'element', box: { x: 64, y: 400, w: 120, h: 0 } }),
      node('n8', { kind: 'spacer', box: { x: 0, y: 500, w: 0, h: 0 } }),
      node('n9', { name: 'Body', box: { x: 64, y: 600, w: 400, h: 60 } }),
    ]);
    const items = checkSquashed(m);
    expect(items).toEqual([expect.objectContaining({ check: 'squashed', severity: 'error', nodeId: 'n7', message: 'Underline is squashed to 0px high' })]);
    expect(checkSquashed(page([node('n7', { name: 'Rule', kind: 'element', box: { x: 64, y: 400, w: 0.4, h: 80 } })]))[0]!.message).toBe('Rule is squashed to 0px wide');
    // A deliberate 1px hairline is not squashed.
    expect(checkSquashed(page([node('n8', { name: 'Hairline', kind: 'element', box: { x: 64, y: 400, w: 952, h: 1 } })]))).toEqual([]);
  });

  test('a straight connector or an arrowhead inside an SVG has a flat box and is not squashed (vb4 P3.2)', () => {
    expect(checkSquashed(page([node('n7', { kind: 'element', inSvg: true, drawn: 'stroke', box: { x: 64, y: 400, w: 120, h: 0 } }), node('n8', { kind: 'element', inSvg: true, box: { x: 0, y: 0, w: 0, h: 0 } })]))).toEqual([]);
  });

  test('checkWidows flags a 3-line body whose last line is one word; a 1-line title is fine', () => {
    const m = page([
      node('n3', { name: 'Body', lines: 3, lastLineWords: 1 }),
      node('n2', { name: 'Headline', lines: 1, lastLineWords: 1 }),
      node('n4', { name: 'Note', lines: 2, lastLineWords: 3 }),
    ]);
    expect(checkWidows(m)).toEqual([expect.objectContaining({ check: 'widow', severity: 'warning', nodeId: 'n3', message: 'Body ends with one word on its last line' })]);
  });

  test('checkAlignment flags left edges 4px apart, not 0px or 40px apart', () => {
    const at = (id: string, name: string, x: number, y: number, w = 400) => node(id, { name, box: { x, y, w, h: 60 } });
    expect(checkAlignment(page([at('n2', 'Headline', 64, 100), at('n3', 'Body', 68, 300, 600)]))).toEqual([
      expect.objectContaining({ check: 'alignment', severity: 'warning', nodeId: 'n3', message: 'Headline and Body left edges are 4px apart' }),
    ]);
    expect(checkAlignment(page([at('n2', 'Headline', 64, 100), at('n3', 'Body', 64, 300, 600)]))).toEqual([]);
    expect(checkAlignment(page([at('n2', 'Headline', 64, 100), at('n3', 'Body', 104, 300, 600)]))).toEqual([]);
  });

  test('checkAlignment skips the page root and decorations and caps at 5 per page', () => {
    const many = Array.from({ length: 8 }, (_, i) => node(`t${i}`, { name: `T${i}`, box: { x: 64 + (i % 2) * 3, y: 100 + i * 120, w: 300 + i * 50, h: 60 } }));
    expect(checkAlignment(page(many))).toHaveLength(5);
    const deco = node('d1', { name: 'Shape', decoration: true, box: { x: 67, y: 900, w: 200, h: 60 } });
    expect(checkAlignment(page([node('n2', { name: 'Headline', box: { x: 64, y: 100, w: 400, h: 60 } }), deco]))).toEqual([]);
  });

  test('checkTypeScale flags 27px and accepts 72px when 72 is on the scale', () => {
    const m = page([node('n2', { name: 'Headline', fontSizePx: 72 }), node('n5', { name: 'Label', fontSizePx: 27 }), node('n6', { kind: 'image', fontSizePx: 13 })]);
    expect(checkTypeScale(m, brand)).toEqual([expect.objectContaining({ check: 'typeScale', severity: 'warning', nodeId: 'n5', message: 'Label is 27px, not on the type scale' })]);
  });

  test('runDesignChecks combines all four for one page', () => {
    const m = page([node('n7', { name: 'Underline', kind: 'element', box: { x: 64, y: 400, w: 120, h: 0 } }), node('n5', { name: 'Label', fontSizePx: 27 })]);
    expect(runDesignChecks(sample(), 'p1', m, brand).map((i) => i.check).sort()).toEqual(['squashed', 'typeScale']);
  });
});
