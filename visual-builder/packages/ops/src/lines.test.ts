import { expect, test } from 'vitest';
import { DesignSchema, LINES, type ElementNode } from '@vb/schema';
import { apply } from './apply.ts';
import { isLine, lineLook, lineNode, lineOps } from './lines.ts';
import { blank, find } from './testkit.ts';

const withLine = (look: (typeof LINES)[number]['look']) => {
  const d = blank();
  d.pages[0]!.root.children = [lineNode('Line', look, 'nxl', { x: 100, y: 200, w: 400 }, '$ink')];
  return d;
};

test('every ready line can be read back as it was made, and is a valid design', () => {
  for (const l of LINES) {
    const d = withLine(l.look);
    expect(DesignSchema.safeParse(d).success, l.slug).toBe(true);
    expect(isLine(find(d, 'nxl')), l.slug).toBe(true);
    expect(lineLook(find(d, 'nxl')), l.slug).toEqual(l.look);
  }
});

test('style, thickness and ends change alone, and the colour stays', () => {
  let d = withLine({ width: 6, style: 'solid', start: null, end: 'arrow' });
  d = apply(d, [{ op: 'set', id: 'nxln1', path: 'attrs.stroke', value: '#FF0000' }], { author: 'user' }).design;
  for (const change of [{ style: 'dashed' }, { style: 'dotted' }, { width: 14 }, { start: 'dot' }, { end: 'square' }, { end: null }, { start: null }, { style: 'solid' }] as const) {
    const before = lineLook(find(d, 'nxl'))!;
    const r = apply(d, lineOps(find(d, 'nxl'), change), { author: 'user' });
    expect(r.skipped).toEqual([]);
    expect(lineLook(find(r.design, 'nxl'))).toEqual({ ...before, ...change });
    expect((find(r.design, 'nxln1') as unknown as ElementNode).attrs!.stroke).toBe('#FF0000');
    expect(DesignSchema.safeParse(r.design).success).toBe(true);
    // And back again.
    expect(lineLook(find(apply(r.design, r.inverse, { author: 'user' }).design, 'nxl'))).toEqual(before);
    d = r.design;
  }
  expect(lineOps(find(d, 'nxl'), {})).toEqual([]);
});

test('other parts are no lines', () => {
  expect(isLine(null)).toBe(false);
  expect(lineOps({ id: 'a', tag: 'div' }, { width: 3 })).toEqual([]);
});
