import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { apply } from '@vb/ops';
import { DesignSchema, type Design, type ElementNode, type Operation, type TextEffect } from '@vb/schema';
import { cleanDesign, closeSharedMeasurer, sharedMeasurer, testEnv, type TestEnv } from '../../test/helpers.ts';
import { lookOver } from './lookOver.ts';

/** The warnings of the editor (docs/carousel-frontend-plan.md, phase 4). */

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
let env: TestEnv;
const text = (id: string, top: number, words: string, style: Record<string, string> = {}, more: Partial<ElementNode> = {}): ElementNode =>
  ({ id, tag: 'p', name: words, style: { position: 'absolute', left: '100px', top: `${top}px`, width: '800px', margin: '0', 'font-size': '60px', 'line-height': '1.2', color: '#111111', ...style }, runs: [{ text: words }], ...more });
const design = (children: ElementNode[]): Design => {
  const d = cleanDesign();
  return DesignSchema.parse({ ...d, claims: [], nextId: 900, pages: [{ ...d.pages[0]!, background: [{ type: 'solid', color: '#FFFFFF' }], root: { id: 'root', tag: 'div', style: { position: 'relative', width: '1080px', height: '1350px' }, children } }] });
};
const look = (d: Design) => lookOver(env.rt, env.projectId, d);
const fixed = async (d: Design, fix: Operation[] | undefined) => { expect(fix).toBeTruthy(); return look(apply(d, fix!, { author: 'user' }).design); };
beforeAll(async () => { env = await testEnv({ design: cleanDesign(), measurer: await sharedMeasurer() }); });
afterAll(async () => { await env.cleanup(); await closeSharedMeasurer(); });

test('good slides raise no warning', async () => {
  expect(await look(design([text('t1', 100, 'Title'), text('t2', 300, 'Body')]))).toEqual([]);
});

test.each([
  ['cut', { height: '20px', overflow: 'hidden' }], ['cut', { left: '700px' }], ['small', { 'font-size': '14px' }], ['overlap', { top: '320px' }],
] as const)('%s is found with a repair that puts it right', async (kind, style) => {
  const d = design([text('t1', 100, 'Title', style), text('t2', 300, 'Body')]);
  const found = await look(d);
  expect(found.map((p) => [p.kind, p.nodeId])).toEqual([[kind, 't1']]);
  expect(await fixed(d, found[0]!.fix)).toEqual([]);
});

test('small words that lie wholly in a title that grew are found', async () => {
  expect((await look(design([text('t1', 100, 'Hi', { 'font-size': '400px' }), text('t2', 300, 'Body')]))).map((p) => p.kind)).toContain('overlap');
});

test('words in the colour of the slide come with the colours that read there', async () => {
  const [p] = await look(design([text('t1', 100, 'Title', { color: '#F4F4F4' })]));
  expect(p).toMatchObject({ kind: 'hard', nodeId: 't1' });
  expect(p!.colours!.use).toBeTruthy();
});

test('behind a padlock nothing is repaired, also when a box around it has the padlock', async () => {
  const small = text('t1', 100, 'Title', { 'font-size': '14px' });
  const box = { id: 'b1', tag: 'div', pinned: true as const, children: [small] };
  for (const d of [design([{ ...small, pinned: true }]), design([box])]) {
    const found = await look(d);
    expect(found.map((p) => [p.kind, p.fix])).toEqual([['small', undefined]]);
  }
});

const EFFECTS: TextEffect[] = [{ kind: 'shadow', color: '#000000', distance: 0.05, blur: 0.1, strength: 0.4 }, { kind: 'outline', color: '#5B4BDB', width: 0.03 }, { kind: 'hollow', width: 0.03 }];
test.each(EFFECTS)('words with the effect $kind are read as they look', async (effect) => {
  expect(await look(design([text('t1', 100, 'Title', { 'font-size': '160px', 'font-weight': '800' }, { effect })]))).toEqual([]);
  // Pale letters stay hard to read; only an outline can save them.
  const pale = await look(design([text('t1', 100, 'Title', { 'font-size': '160px', 'font-weight': '800', color: '#F4F4F4' }, { effect })]));
  if (effect.kind !== 'outline') expect(pale.map((p) => p.kind)).toEqual(['hard']);
});
