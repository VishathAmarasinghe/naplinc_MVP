import { expect, test } from 'vitest';
import type { Concept } from '@vb/schema';
import { conceptsDiffer, cosine } from './conceptsDiffer.ts';

const c = (id: string, strategy: Concept['strategy'], idea: string): Concept =>
  ({ id, strategy, archetype: 'grid', idea, headline: idea, structure: [], itemTreatment: null, visual: `${idea} drawn big`, approach: 'free', borrows: [], newIdea: '' });

/** Vectors chosen per idea so the cosine is known exactly. */
const embedFrom = (byIdea: Record<string, number[]>) => async (texts: string[]) => texts.map((t) => byIdea[Object.keys(byIdea).find((k) => t.startsWith(k))!]!);

test('duplicate strategies -> not ok with reason "strategies must differ"', async () => {
  const r = await conceptsDiffer([c('c1', 'metaphor', 'a'), c('c2', 'metaphor', 'b'), c('c3', 'data', 'c')], embedFrom({ a: [1, 0, 0], b: [0, 1, 0], c: [0, 0, 1] }));
  expect(r).toEqual({ ok: false, reason: 'strategies must differ' });
});

test('two near-identical ideas (cosine 0.95) -> not ok naming the pair', async () => {
  const near = [0.95, Math.sqrt(1 - 0.95 ** 2), 0];
  expect(cosine([1, 0, 0], near)).toBeCloseTo(0.95, 6);
  const r = await conceptsDiffer([c('c1', 'metaphor', 'a'), c('c2', 'example', 'b'), c('c3', 'data', 'c')], embedFrom({ a: [1, 0, 0], b: near, c: [0, 0, 1] }));
  expect(r.ok).toBe(false);
  expect(r.reason).toBe('concepts c1 and c2 are too similar (0.95); make c2 a different idea');
});

test('three different strategies and distinct ideas are ok', async () => {
  const r = await conceptsDiffer([c('c1', 'metaphor', 'a'), c('c2', 'example', 'b'), c('c3', 'data', 'c')], embedFrom({ a: [1, 0, 0], b: [0.87, Math.sqrt(1 - 0.87 ** 2), 0], c: [0, 0, 1] }));
  expect(r).toEqual({ ok: true, reason: null });
});
