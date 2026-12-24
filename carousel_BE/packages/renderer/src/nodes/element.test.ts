import { describe, expect, test } from 'vitest';
import type { ElementNode, Node, SpacerNode } from '@vb/schema';
import { sample, testCtx } from '../testkit.ts';
import { renderElement } from './element.ts';
import { renderNode, type NodeEnv } from './index.ts';

const d = sample();
const env: NodeEnv = { ctx: testCtx(), tokens: d.tokens, isRoot: false };
const kids = (d.pages[0]!.root.children ?? []) as Node[];
const byId = (id: string, nodes: Node[] = [d.pages[0]!.root, d.pages[1]!.root]): Node => {
  for (const n of nodes) {
    if (n.id === id) return n;
    const c = (n as ElementNode).children;
    if (c) { try { return byId(id, c); } catch { /* keep looking */ } }
  }
  throw new Error(`no ${id}`);
};

describe('element nodes', () => {
  test('headline with accent run', () => {
    const h1 = { ...(kids[0] as ElementNode) };
    delete h1.style;
    expect(renderNode(h1, env)).toBe('<h1 data-vb-id="n2" data-name="Headline" data-role="title"><span>One key opens </span><span data-mark="accent" style="color:var(--accent)">all your doors</span></h1>');
  });

  test('style is emitted with tokens resolved', () => {
    expect(renderNode(byId('n14'), env)).toContain('background:var(--accent);border-radius:24px');
  });

  test('names with markup are escaped', () => {
    const n: ElementNode = { id: 'n50', tag: 'p', name: 'A "quote" <x>', runs: [{ text: 'hi' }] };
    expect(renderNode(n, env)).toBe('<p data-vb-id="n50" data-name="A &quot;quote&quot; &lt;x&gt;"><span>hi</span></p>');
  });

  test('move combines with existing transform', () => {
    const n: ElementNode = { id: 'n51', tag: 'div', style: { transform: 'rotate(2deg)', color: '$ink' }, move: { x: -40, y: 0 }, children: [] };
    expect(renderNode(n, env)).toBe('<div data-vb-id="n51" style="transform:translate(-40px, 0px) rotate(2deg);color:var(--ink)"></div>');
    const m: ElementNode = { id: 'n52', tag: 'div', move: { x: 5, y: 6 } };
    expect(renderNode(m, env)).toBe('<div data-vb-id="n52" style="transform:translate(5px, 6px)"></div>');
  });

  test('move of a drawn shape keeps its own transform', () => {
    const n: ElementNode = { id: 'n56', tag: 'g', attrs: { transform: 'rotate(8 40 40)' }, move: { x: 5, y: 6 } };
    expect(renderNode(n, env)).toBe('<g data-vb-id="n56" transform="translate(5 6) rotate(8 40 40)"></g>');
  });

  test('root node is forced to the page box before its own style', () => {
    const html = renderNode(d.pages[0]!.root, { ...env, isRoot: true });
    expect(html.startsWith('<div data-vb-id="n1" data-name="Page" style="position:absolute;left:0;top:0;width:1080px;height:1350px;padding:64px;display:flex')).toBe(true);
  });

  test('children of the root are not forced', () => {
    const html = renderNode(d.pages[0]!.root, { ...env, isRoot: true });
    expect(html.match(/position:absolute;left:0;top:0/g)).toHaveLength(1);
  });

  test('free node renders absolute with page coordinates and z-index', () => {
    expect(renderNode(byId('n14'), env)).toBe(
      '<div data-vb-id="n14" data-name="Badge" data-role="group" style="position:absolute;left:616px;top:1100px;width:400px;height:120px;z-index:1;background:var(--accent);border-radius:24px;padding:16px 24px"><span data-vb-id="n17" data-role="label"><span>38% faster</span></span></div>',
    );
  });

  test('free node without height leaves height to content', () => {
    const n: ElementNode = { id: 'n53', tag: 'div', position: { x: 1, y: 2, w: 30, z: 0, home: { parentId: 'n1', afterId: null } } };
    expect(renderNode(n, env)).toBe('<div data-vb-id="n53" style="position:absolute;left:1px;top:2px;width:30px;z-index:0"></div>');
  });

  test('svg rect keeps geometry attrs and data-vb-id', () => {
    expect(renderNode(byId('n7'), env)).toBe(
      '<svg data-vb-id="n7" data-name="Underline" data-role="decoration" viewBox="0 0 952 16" width="952" height="16"><rect data-vb-id="n8" x="0" y="0" width="320" height="16" rx="8" fill="var(--accent)"></rect></svg>',
    );
  });

  test('svg attribute token refs resolve and values are escaped', () => {
    const n: ElementNode = { id: 'n54', tag: 'rect', attrs: { fill: '$accent', d: 'a"b' } };
    expect(renderNode(n, env)).toBe('<rect data-vb-id="n54" fill="var(--accent)" d="a&quot;b"></rect>');
  });

  test('svg text renders runs as plain escaped text', () => {
    const n: ElementNode = { id: 'n55', tag: 'text', attrs: { x: '0' }, runs: [{ text: 'A<B', mark: 'accent' }, { text: ' C' }] };
    expect(renderNode(n, env)).toBe('<text data-vb-id="n55" x="0">A&lt;B C</text>');
  });

  test('br is a void element', () => {
    expect(renderNode({ id: 'n56', tag: 'br' }, env)).toBe('<br data-vb-id="n56">');
  });

  test('spacer renders fixed box', () => {
    expect(renderNode(byId('n15') as SpacerNode, env)).toBe('<div data-vb-id="n15" data-vb-spacer style="width:400px;height:120px;flex:none"></div>');
  });
});

test('a hidden part keeps its place; a turned one turns after its shift and before its own transform', () => {
  const css = (over: object) => /style="([^"]*)"/.exec(renderElement({ id: 'n1', tag: 'div', ...over } as never, { ctx: testCtx(), tokens: {}, isRoot: false } as never, () => ''))?.[1];
  expect(css({ hidden: true, style: { color: '$ink' } })).toBe('color:var(--ink);visibility:hidden');
  expect(css({ angle: 15, move: { x: 3, y: 4 }, style: { transform: 'scale(2)' } })).toBe('transform:translate(3px, 4px) rotate(15deg) scale(2)');
  const shape = renderElement({ id: 'n1', tag: 'rect', angle: 10, move: { x: 1, y: 2 }, attrs: { transform: 'scale(2)' } } as never, { ctx: testCtx(), tokens: {}, isRoot: false } as never, () => '');
  expect(shape).toContain('transform="translate(1 2) rotate(10) scale(2)"');
  expect(shape).not.toContain('style=');
});
