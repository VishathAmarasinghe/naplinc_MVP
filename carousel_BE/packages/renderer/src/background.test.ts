import { describe, expect, test } from 'vitest';
import type { BackgroundLayer } from '@vb/schema';
import { renderBackground } from './background.ts';
import type { NodeEnv } from './nodes/index.ts';
import { sample, testCtx } from './testkit.ts';

const env: NodeEnv = { ctx: testCtx(), tokens: sample().tokens, isRoot: false };

describe('renderBackground', () => {
  test('each layer is an absolute inset div with its index, in order', () => {
    const layers: BackgroundLayer[] = [
      { type: 'solid', color: '$bg' },
      { type: 'gradient', angle: 155, from: '$bg', to: '$bg-dark' },
      { type: 'dots', gap: 54, color: '$ink', opacity: 0.16 },
      { type: 'image', asset: 'a1', focus: { x: 0.5, y: 0.25 } },
      { type: 'overlay', color: '#000000', opacity: 0.55 },
    ];
    expect(renderBackground(layers, env)).toBe(
      '<div data-vb-bg="0" style="position:absolute;inset:0;background:var(--bg)"></div>'
      + '<div data-vb-bg="1" style="position:absolute;inset:0;background:linear-gradient(155deg, var(--bg), var(--bg-dark))"></div>'
      + '<div data-vb-bg="2" style="position:absolute;inset:0;background-image:radial-gradient(circle, var(--ink) 0 3px, transparent 3.5px);background-size:54px 54px;opacity:0.16"></div>'
      + '<div data-vb-bg="3" style="position:absolute;inset:0;background:url(&#39;/files/projects/p/assets/a1.preview.jpg&#39;) center/cover no-repeat;background-position:50% 25%"></div>'
      + '<div data-vb-bg="4" style="position:absolute;inset:0;background:#000000;opacity:0.55"></div>',
    );
  });

  test('dots layer css', () => {
    expect(renderBackground([{ type: 'dots', gap: 54, color: '$ink', opacity: 0.16 }], env)).toContain('background-size:54px 54px');
  });

  test('no layers renders nothing', () => {
    expect(renderBackground([], env)).toBe('');
  });
});
