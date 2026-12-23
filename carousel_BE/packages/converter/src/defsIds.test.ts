import { expect, test } from 'vitest';
import type { ElementNode } from '@vb/schema';
import { sanitise } from './sanitise.ts';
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

test('arrow markers keep their id and references, inside defs or written straight in the svg (vb4 P3.2)', () => {
  const page = (marker: string) => `<div data-name="Page"><svg viewBox="0 0 9 9">${marker}<line x1="0" y1="0" x2="9" y2="9" stroke="#FFFFFF" marker-end="url(#a)"></line></svg></div>`;
  const marker = '<marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="#FFFFFF"></path></marker>';
  for (const html of [page(`<defs>${marker}</defs>`), page(marker)]) {
    const clean = sanitise(html);
    expect(clean.lost).toEqual([]);
    const { root } = toDesignPage(clean.html, { ids: createIdGen(1), iconSearch: () => null, assetIds: new Set(), pageId: 'p1' });
    const json = JSON.stringify(root);
    expect(json).toContain('"id":"n2-a"');
    expect(json).toContain('"marker-end":"url(#n2-a)"');
    expect(json).toContain('"markerWidth":"5"');
  }
  expect(sanitise(page(marker).replace('url(#a)', 'url(https://x.example.com/a.svg#a)')).lost).toEqual([expect.objectContaining({ kind: 'value' })]);
});
