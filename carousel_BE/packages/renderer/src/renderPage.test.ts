import { describe, expect, test } from 'vitest';
import { blockItemIds, textTones, walkNodes, type BlockNode, type Design } from '@vb/schema';
import { collectAssetIds, collectIconNames, renderAllPages, renderPage, RenderError } from './renderPage.ts';
import { brand, sample, testCtx } from './testkit.ts';

describe('renderPage', () => {
  test('sample design page p1 contains page wrapper, tokens, font faces and every node id', () => {
    const d = sample();
    const html = renderPage(d, 'p1', testCtx());
    expect(html).toContain('<div data-vb-page="p1" style="position:relative;width:1080px;height:1350px;overflow:hidden;--accent:#FFC94A;');
    expect(html).toContain('@font-face{font-family:\'Outfit\'');
    expect(html).toContain('data-vb-bg="0"');
    expect(html).toContain('data-vb-bg="1"');
    for (const n of walkNodes(d.pages[0]!.root)) expect(html).toContain(`data-vb-id="${n.id}"`);
    const block = d.pages[0]!.root.children!.find((n) => n.id === 'n3') as BlockNode;
    for (const id of blockItemIds(block.data)) expect(html).toContain(`data-vb-item="${id}"`);
    expect(html).not.toContain('data-vb-block-error');
  });

  test('deterministic: two calls give identical strings', () => {
    expect(renderPage(sample(), 'p1', testCtx())).toBe(renderPage(sample(), 'p1', testCtx()));
    expect(renderPage(sample(), 'p11', testCtx())).toBe(renderPage(sample(), 'p11', testCtx()));
  });

  test('unknown page throws', () => {
    expect(() => renderPage(sample(), 'p9', testCtx())).toThrow(RenderError);
    expect(() => renderPage(sample(), 'p9', testCtx())).toThrow('unknown page p9');
  });

  test('page with image background and auto tone overrides --ink', () => {
    const t = textTones(brand).onDark;
    const html = renderPage(sample(), 'p11', testCtx());
    expect(html).toContain(`--panel:#232046;--ink:${t.ink};--ink-muted:${t['ink-muted']}"`);
    // p1 has no image layer: no override after the tokens
    expect(renderPage(sample(), 'p1', testCtx())).toMatch(/--panel:#232046">/);
  });

  test('the root is forced to the page box and free nodes are absolute', () => {
    const html = renderPage(sample(), 'p11', testCtx());
    expect(html).toContain('data-vb-id="n12" data-name="Page" style="position:absolute;left:0;top:0;width:1080px;height:1350px;');
    expect(html).toContain('data-vb-id="n14" data-name="Badge" data-role="group" style="position:absolute;left:616px;top:1100px;');
  });

  test('renderAllPages renders every page in order', () => {
    expect(renderAllPages(sample(), testCtx()).map((p) => p.pageId)).toEqual(['p1', 'p11']);
  });

  test('collectIconNames includes block item icons', () => {
    expect(collectIconNames(sample())).toEqual(['tabler:hammer', 'tabler:key', 'tabler:search']);
  });

  test('collectIconNames includes icons a block design draws itself', () => {
    const d: Design = sample();
    d.pages[0]!.root.children!.push({
      id: 'n30', type: 'block', block: 'beforeAfter', design: 'twoPanels',
      data: { before: { title: 'B', points: [{ id: 'x1', text: 'a' }] }, after: { title: 'A', points: [{ id: 'y1', text: 'b' }] } },
    });
    expect(collectIconNames(d)).toEqual(expect.arrayContaining(['tabler:check', 'tabler:x']));
  });

  test('collectAssetIds covers image nodes and background images', () => {
    expect(collectAssetIds(sample())).toEqual(['a1']);
  });
});
