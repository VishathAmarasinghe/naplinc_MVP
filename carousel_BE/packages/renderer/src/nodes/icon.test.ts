import { describe, expect, test } from 'vitest';
import type { IconNode } from '@vb/schema';
import { sample, testCtx } from '../testkit.ts';
import { renderNode, type NodeEnv } from './index.ts';

const d = sample();
const env: NodeEnv = { ctx: testCtx(), tokens: d.tokens, isRoot: false };
const icon: IconNode = { id: 'n6', type: 'icon', name: 'Key icon', icon: 'tabler:key', size: 96, color: '$accent' };

describe('icon nodes', () => {
  test('icon node renders inline svg with size and colour var', () => {
    const html = renderNode(icon, env);
    expect(html.startsWith('<span data-vb-id="n6" data-name="Key icon" style="display:inline-flex;width:96px;height:96px;color:var(--accent);flex:none"><svg width="100%" height="100%" ')).toBe(true);
    expect(html.endsWith('</svg></span>')).toBe(true);
  });

  test('missing icon renders dashed placeholder', () => {
    const html = renderNode({ ...icon, icon: 'tabler:gone' as const }, env);
    expect(html).toBe('<span data-vb-id="n6" data-name="Key icon" data-vb-missing-icon="tabler:gone" style="display:inline-flex;width:96px;height:96px;color:var(--accent);flex:none;border:2px dashed currentColor;border-radius:8px"></span>');
  });

  test('move applies to an icon', () => {
    expect(renderNode({ ...icon, move: { x: 4, y: 0 } }, env)).toContain('flex:none;transform:translate(4px, 0px)');
  });
});
