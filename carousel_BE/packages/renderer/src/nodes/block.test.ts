import { describe, expect, test } from 'vitest';
import type { BlockNode, ElementNode } from '@vb/schema';
import { sample, testCtx } from '../testkit.ts';
import { renderNode, type NodeEnv } from './index.ts';

const d = sample();
const env: NodeEnv = { ctx: testCtx(), tokens: d.tokens, isRoot: false };
const stat: BlockNode = { id: 'n30', type: 'block', block: 'bigStat', design: 'plain', name: 'Stat', data: { value: '38%', label: 'faster', icon: null } };

describe('block nodes', () => {
  test('wrapper carries id, name and block data attributes, then the block html', () => {
    const html = renderNode(stat, env);
    expect(html.startsWith('<div data-vb-id="n30" data-name="Stat" data-block="bigStat" data-design="plain" style="width:100%">')).toBe(true);
    expect(html).toContain('38%');
  });

  test('renderer shows an error box for invalid block data and keeps rendering siblings', () => {
    const bad: BlockNode = { ...stat, data: { value: '123456789', label: 'x', icon: null } };
    const parent: ElementNode = { id: 'n40', tag: 'div', children: [bad, { id: 'n41', tag: 'p', runs: [{ text: 'still here' }] }] };
    const html = renderNode(parent, env);
    expect(html).toContain('data-vb-block-error');
    expect(html).toContain('bigStat: value: ');
    expect(html).toContain('still here');
  });

  test('an unknown design shows an error box', () => {
    expect(renderNode({ ...stat, design: 'fancy' }, env)).toContain('design &quot;fancy&quot; is not one of iconLeft, plain');
  });

  test('an unknown palette falls back to the brand palette', () => {
    const html = renderNode({ ...stat, block: 'compare' as const, design: 'bars', palette: 'neon', data: { items: [{ id: 'c1', label: 'A', value: 1 }, { id: 'c2', label: 'B', value: 2 }], unit: '' } }, env);
    expect(html).toContain('var(--accent)');
  });
});
