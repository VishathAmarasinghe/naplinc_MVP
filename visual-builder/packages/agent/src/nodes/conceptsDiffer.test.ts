import { describe, expect, test } from 'vitest';
import type { Archetype, Concept } from '@vb/schema';
import { conceptProblems, conceptsDiffer, cosine, settleConcepts, uncoveredItems } from './conceptsDiffer.ts';

const ARCH: Archetype[] = ['grid', 'timeline', 'split'];
const c = (id: string, strategy: Concept['strategy'], idea: string, over: Partial<Concept> = {}): Concept => ({
  id, strategy, archetype: ARCH[Number(id.slice(1)) - 1]!, idea, headline: idea, structure: [{ zone: 'Header', share: 0.4, holds: '' }, { zone: 'Body', share: 0.6, holds: '' }],
  itemTreatment: null, visual: `${idea} drawn big`, approach: 'free', borrows: [], newIdea: '', ...over,
});
const three = (over: Partial<Concept>[] = []): Concept[] => [
  c('c1', 'metaphor', 'a', over[0]), c('c2', 'example', 'b', over[1]), c('c3', 'data', 'c', over[2]),
];
const single = { format: 'single' as const };

/** Vectors chosen per idea so the cosine is known exactly. */
const embedFrom = (byIdea: Record<string, number[]>) => async (texts: string[]) => texts.map((t) => byIdea[Object.keys(byIdea).find((k) => t.startsWith(k))!]!);
const far = embedFrom({ a: [1, 0, 0], b: [0, 1, 0], c: [0, 0, 1] });

describe('conceptsDiffer', () => {
  test('duplicate strategies or archetypes are not ok', async () => {
    expect(await conceptsDiffer(three([{}, { strategy: 'metaphor' }]), far)).toEqual({ ok: false, reason: 'strategies must differ' });
    expect(await conceptsDiffer(three([{}, { archetype: 'grid' }]), far)).toEqual({ ok: false, reason: 'archetypes must differ' });
  });

  test('two near-identical ideas (cosine 0.95) -> not ok naming the pair', async () => {
    const near = [0.95, Math.sqrt(1 - 0.95 ** 2), 0];
    expect(cosine([1, 0, 0], near)).toBeCloseTo(0.95, 6);
    const r = await conceptsDiffer(three(), embedFrom({ a: [1, 0, 0], b: near, c: [0, 0, 1] }));
    expect(r.reason).toBe('concepts c1 and c2 are too similar (0.95); make c2 a different idea');
  });

  test('similarity is judged on idea + headline, not on the visual', async () => {
    const seen: string[] = [];
    await conceptsDiffer(three([{ headline: 'Headline one' }]), async (t) => { seen.push(...t); return far(t); });
    expect(seen[0]).toBe('a Headline one');
  });

  test('three different strategies, archetypes and distinct ideas are ok', async () => {
    const r = await conceptsDiffer(three(), embedFrom({ a: [1, 0, 0], b: [0.87, Math.sqrt(1 - 0.87 ** 2), 0], c: [0, 0, 1] }));
    expect(r).toEqual({ ok: true, reason: null });
  });
});

describe('hard rules', () => {
  test('structure shares add up to 0.9-1.1; the headline has at most 10 words', () => {
    const zones = (...shares: number[]) => ({ structure: shares.map((share) => ({ zone: 'z', share, holds: '' })) });
    expect(conceptProblems(three([zones(0.4, 0.5), zones(0.5, 0.6)]), single)).toEqual([]);
    expect(conceptProblems(three([zones(0.3, 0.3)]), single)).toEqual(['c1: structure shares add up to 0.60; they must add up to about 1.0 (0.9-1.1)']);
    expect(conceptProblems(three([{ headline: 'one two three four five six seven eight nine ten eleven' }]), single)).toEqual(['c1: the headline has 11 words; at most 10']);
  });

  test('every brief item is accounted for: itemTreatment on a single list, the page plan on a carousel', () => {
    const items = ['No screens 1 hour before bed', 'Keep the room at 18 degrees', 'Same wake time every day'];
    const brief = { items, contentShape: 'list' as const };
    const treated = { itemTreatment: 'icon, title, one line' };
    expect(conceptProblems(three([treated, treated, {}]), { ...single, brief })).toEqual([expect.stringMatching(/^c3: itemTreatment is missing/)]);
    const plan = (...messages: string[]) => ({ pages: messages.map((message, i) => ({ role: i ? 'content' as const : 'cover' as const, message })) });
    const full = plan('Sleep better', 'Screens off before bed', 'A room at 18 degrees', 'Wake at the same time');
    const short = plan('Sleep better', 'Screens off before bed', 'Wake at the same time');
    expect(conceptProblems(three([full, full, short]), { format: 'carousel', brief })).toEqual(['c3: the page plan leaves out brief items: "Keep the room at 18 degrees"']);
    expect(uncoveredItems(items, ['A list of habits'])).toEqual(items);
  });

  test('"three more" needs at least two archetypes the user has not seen, or as many as are left', () => {
    const earlier = [c('c9', 'story', 'x', { archetype: 'grid' }), c('c8', 'contrast', 'y', { archetype: 'timeline' })];
    expect(conceptProblems(three(), { ...single, earlier })).toEqual([expect.stringMatching(/^at least 2 concepts need an archetype not shown before \(shown: grid, timeline\)/)]);
    expect(conceptProblems(three([{}, { archetype: 'map' }]), { ...single, earlier })).toEqual([]);
    expect(conceptProblems(three(), { ...single, earlier, usable: ['grid', 'timeline', 'split'] })).toEqual([]);
  });

  test('a block that cannot hold the items is named with its limit; settling draws it freely and scales the shares', () => {
    const brief = { items: Array.from({ length: 7 }, (_, i) => `Tip ${i + 1}`), contentShape: 'list' as const };
    const t = { itemTreatment: 'card' };
    const bad = three([{ ...t, approach: 'block', block: 'timeline' }, { ...t, structure: [{ zone: 'a', share: 1, holds: '' }, { zone: 'b', share: 1, holds: '' }] }, t]);
    const rules = { ...single, brief };
    expect(conceptProblems(bad, rules)[0]).toBe('c1: timeline holds at most 6 items; the brief has 7; use a block that fits or approach free');
    const settled = settleConcepts(bad, rules);
    expect(settled[0]).toMatchObject({ approach: 'free' });
    expect(settled[0]!.block).toBeUndefined();
    expect(settled[1]!.structure.map((z) => z.share)).toEqual([0.5, 0.5]);
    expect(conceptProblems(settled, rules)).toEqual([]);
  });
});
