// @vitest-environment jsdom
import { expect, test } from 'vitest';
import type { Design } from '@vb/schema';
import sampleJson from '../../../../packages/schema/fixtures/sample-design.json' with { type: 'json' };
import { CanvasBridge } from './bridge.ts';
import { freeOp } from './freeMove.ts';

test('freeOp copies computed inherited styles and spacer size', () => {
  const design = structuredClone(sampleJson) as unknown as Design;
  const iframe = document.createElement('iframe');
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument!;
  doc.body.innerHTML = `<div data-vb-page="p1"><div data-vb-id="n1"><div data-vb-id="n5" style="font-family: Outfit, sans-serif; font-size: 34px; font-weight: 700; line-height: 1.2; color: rgb(255, 201, 74); text-align: center; letter-spacing: 1px">Key</div></div></div>`;
  const bridge = new CanvasBridge(doc, 1);
  bridge.rectOf = (id: string) => (id === 'n5' ? { x: 64, y: 900, w: 400, h: 96 } : null);
  delete (design.pages[0]!.root.children![3] as { move?: unknown }).move; // n5 without its nudge
  // one free part already on the page at z 3
  (design.pages[0]!.root.children![1] as { position?: unknown }).position = { x: 0, y: 0, w: 10, z: 3, home: { parentId: 'n1', afterId: 'n2' } };

  expect(freeOp(bridge, design, 'n5')).toEqual({
    op: 'free',
    id: 'n5',
    position: { x: 64, y: 900, w: 400, z: 4 },
    spacer: { w: 400, h: 96 },
    inherited: {
      'font-family': 'Outfit, sans-serif',
      'font-size': '34px',
      'font-weight': '700',
      'line-height': '1.2',
      color: '$accent',
      'text-align': 'center',
      'letter-spacing': '1px',
    },
  });
});

test('colours that are not tokens become hex', async () => {
  const { cssColorToHex } = await import('./freeMove.ts');
  expect(cssColorToHex('rgb(18, 52, 86)')).toBe('#123456');
  expect(cssColorToHex('rgba(255, 255, 255, 0.5)')).toBe('#FFFFFF');
  expect(cssColorToHex('#abcdef')).toBe('#ABCDEF');
  expect(cssColorToHex('papayawhip')).toBeNull();
});

test('a part with a move nudge keeps its place: the position leaves the nudge out', () => {
  const design = structuredClone(sampleJson) as unknown as Design; // n5 has move { x: -40, y: 0 }
  const iframe = document.createElement('iframe');
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument!;
  doc.body.innerHTML = `<div data-vb-page="p1"><div data-vb-id="n1"><div data-vb-id="n5">Key</div></div></div>`;
  const bridge = new CanvasBridge(doc, 1);
  bridge.rectOf = () => ({ x: 24, y: 900, w: 400, h: 96 });
  const op = freeOp(bridge, design, 'n5') as { position: { x: number; y: number } };
  expect(op.position).toMatchObject({ x: 64, y: 900 });
});
