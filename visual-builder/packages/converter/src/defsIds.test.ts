import { expect, test } from 'vitest';
import type { ElementNode } from '@vb/schema';
import { createIdGen, toDesignPage } from './toDesign.ts';

test('defs gradient id g1 under node n4 becomes n4-g1 and fill="url(#n4-g1)"', () => {
  const html = '<div data-name="Page"><p>a</p><p>b</p><svg viewBox="0 0 4 4"><defs><linearGradient id="g1"><stop offset="0" stop-color="#FFFFFF"/></linearGradient><clipPath id="c1"><rect width="2" height="2"/></clipPath></defs><g clip-path="url(#c1)"><rect width="4" height="4" fill="url(#g1)" stroke="url(#other)"/></g></svg></div>';
  const { root } = toDesignPage(html, { ids: createIdGen(1), iconSearch: () => null, assetIds: new Set(), pageId: 'p1' });
  const svg = root.children![2] as ElementNode;
  expect(svg.id).toBe('n4');
  const defs = svg.children![0] as ElementNode;
  expect((defs.children![0] as ElementNode).attrs).toEqual({ id: 'n4-g1' });
  expect((defs.children![1] as ElementNode).attrs).toEqual({ id: 'n4-c1' });
  const g = svg.children![1] as ElementNode;
  expect(g.attrs).toEqual({ 'clip-path': 'url(#n4-c1)' });
  // a reference to an id that is not in these defs is left alone
  expect((g.children![0] as ElementNode).attrs).toEqual({ width: '4', height: '4', fill: 'url(#n4-g1)', stroke: 'url(#other)' });
});
