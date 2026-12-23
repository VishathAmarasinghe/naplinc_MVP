import { expect, test } from 'vitest';
import type { Design } from '@vb/schema';
import { checkTypeScaleConsistency } from './consistency.ts';
import { node, page, sample } from './testkit.ts';

const carousel = (): Design => {
  const d = sample();
  const cover = d.pages[0]!;
  d.pages = ['p1', 'p2', 'p3'].map((id) => ({ ...structuredClone(cover), id }));
  return d;
};
const text = (id: string, role: string, px: number) => node(id, { kind: 'text', role, fontSizePx: px });

test('consistency error names role, sizes and pages', () => {
  const ms = {
    p1: page([text('n2', 'title', 72), text('n3', 'body', 28)], { pageId: 'p1' }),
    p2: page([text('n2', 'title', 72), text('n3', 'body', 28), text('n9', 'source', 22)], { pageId: 'p2' }),
    p3: page([text('n2', 'title', 56), text('n3', 'body', 28)], { pageId: 'p3' }),
  };
  expect(checkTypeScaleConsistency(carousel(), ms)).toEqual([
    { check: 'consistency', severity: 'error', pageId: 'p3', nodeId: 'n2', nodeName: 'text n2', message: 'title is 72px on p1 but 56px on p3', measured: { px: 56 } },
  ]);
});

test('same sizes on every page, roles on one page only, and untagged text give no items', () => {
  const ms = {
    p1: page([text('n2', 'title', 72), node('n4', { kind: 'text', fontSizePx: 40 })], { pageId: 'p1' }),
    p2: page([text('n2', 'title', 72.2), node('n4', { kind: 'text', fontSizePx: 30 }), text('n7', 'label', 22)], { pageId: 'p2' }),
  };
  expect(checkTypeScaleConsistency(carousel(), ms)).toEqual([]);
});

test('a role with two sizes on one page must have the same two sizes elsewhere', () => {
  const ms = {
    p1: page([text('n2', 'body', 28), text('n3', 'body', 34)], { pageId: 'p1' }),
    p2: page([text('n2', 'body', 28)], { pageId: 'p2' }),
  };
  expect(checkTypeScaleConsistency(carousel(), ms)).toEqual([
    expect.objectContaining({ pageId: 'p2', message: 'body is 28px, 34px on p1 but 28px on p2' }),
  ]);
});
