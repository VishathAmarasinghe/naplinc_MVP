import { describe, expect, test } from 'vitest';
import brandJson from '../../../workspace/brand.json' with { type: 'json' };
import { loadBrand, newDesign, type Design, type ElementNode } from '@vb/schema';
import { partsFromBeside, renderBackground, renderNode, renderPage, type RenderCtx } from './index.ts';

const brand = loadBrand(brandJson);
const ctx: RenderCtx = { brand, icon: () => undefined, assetUrl: (a) => `/a/${a}`, assets: {}, filesBaseUrl: '/files', mode: 'export' };
const env = { ctx, tokens: { bg: '#FFFFFF', accent: '#5B4BDB' } as const, isRoot: false };

describe('layers and fillings', () => {
  test('gradients with several colours: in a line, round and around a point', () => {
    const css = (more: object) => renderBackground([{ type: 'gradient', angle: 90, from: '$bg', to: '$accent', via: [{ color: '#FF0000', at: 0.3 }], ...more }], env);
    expect(css({})).toContain('linear-gradient(90deg, var(--bg), #FF0000 30%, var(--accent))');
    expect(css({ shape: 'round', at: { x: 1, y: 0 }, opacity: 0.5 })).toMatch(/radial-gradient\(circle farthest-corner at 100% 0%, .*;opacity:0.5/);
    expect(css({ shape: 'circle' })).toContain('conic-gradient(from 90deg at 50% 50%, var(--bg) 0%, #FF0000 15%, var(--accent) 50%, #FF0000 85%, var(--bg) 100%)');
    expect(css({ off: true })).toBe('');
  });
  test('a pattern has the colour itself, because its picture does not know the palette', () => {
    const html = renderBackground([{ type: 'pattern', pattern: 'grid', color: '$accent', opacity: 0.2, scale: 2, fade: 'middle' }], env);
    expect(html).toContain('stroke=%27%235B4BDB%27');
    expect(html).not.toContain('$accent');
  });
  test('a box takes a gradient or a pattern over its own colour, a shape in a drawing too', () => {
    const box: ElementNode = { id: 'b', tag: 'div', style: { background: '$accent' }, filling: { type: 'pattern', pattern: 'dots', color: '$bg', opacity: 0.5 } };
    expect(renderNode(box, env)).toMatch(/background:var\(--accent\);background-image:url\(/);
    const svg: ElementNode = { id: 's', tag: 'svg', attrs: { viewBox: '0 0 10 10' }, children: [{ id: 'c', tag: 'path', attrs: { d: 'M0 0H9Z', fill: '$accent' }, filling: { type: 'gradient', angle: 0, from: '$bg', to: '$accent' } }] };
    expect(renderNode(svg, env)).toContain('<defs data-vb-fill=""><linearGradient id="fill-c"');
    expect(renderNode(svg, env)).toContain('style="fill:url(#fill-c)"');
  });
});

describe('over the edge', () => {
  const part = (id: string, style: Record<string, string>, more: Partial<ElementNode> = {}): ElementNode => ({ id, tag: 'div', over: true, style: { position: 'absolute', height: '10px', ...style }, ...more });
  const design = (kids: ElementNode[]): Design => { const d = newDesign(brand, 'carousel'); return { ...d, pages: ['p1', 'p2', 'p3'].map((id, i) => ({ id, background: [], root: { id: `r${i}`, tag: 'div', children: i ? [] : kids } })) }; };
  const seen = (d: Design, id: string) => partsFromBeside(d, id).flatMap((b) => [...b.behind, ...b.front].map((n) => n.id));
  test('only what reaches the next slide is drawn there; a very wide part reaches further', () => {
    const d = design([part('a', { left: '1000px', width: '200px' }), part('b', { left: '100px', width: '200px' }), part('c', { left: '-50px', width: '3000px' }), part('d', { left: '1000px', width: '200px' }, { over: false }), part('e', { left: '1000px', width: '200px' }, { hidden: true })]);
    expect(seen(d, 'p2')).toEqual(['a', 'c']);
    expect(seen(d, 'p3')).toEqual(['c']);
    expect(seen(d, 'p1')).toEqual([]);
    expect(renderPage(d, 'p2', ctx)).toContain('<div data-vb-over="p1" style="position:absolute;left:-1080px;');
  });
  test('it lies under the words or over them, as on its own slide', () => {
    const d = design([part('a', { left: '1000px', width: '200px' }), { id: 't', tag: 'p', runs: [{ text: 'Words' }] }, part('b', { left: '1000px', width: '200px' })]);
    const [b] = partsFromBeside(d, 'p2');
    expect([b!.behind.map((n) => n.id), b!.front.map((n) => n.id)]).toEqual([['a'], ['b']]);
  });
});
