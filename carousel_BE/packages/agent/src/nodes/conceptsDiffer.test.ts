import { describe, expect, test } from 'vitest';
import type { CompositionFamily, Concept, ConceptDirection } from '@vb/schema';
import { conceptProblems, conceptsDiffer, cosine, settleConcepts, stacksIdenticalBoxes, uncoveredItems } from './conceptsDiffer.ts';

const FAMILIES: CompositionFamily[] = ['type-poster', 'timeline-path', 'split'];
const THEMES = ['night', 'light', 'night'];
const direction = (i: number, over: Partial<ConceptDirection> = {}): ConceptDirection => ({
  family: FAMILIES[i]!, theme: THEMES[i]!, type: 'one statement at hero size', wireframe: '  HEADLINE\n\n  big type', boldMove: 'the statement',
  material: 'type', imageBrief: null, avoid: 'cards', ...over,
});
type Over = Partial<Omit<Concept, 'direction'>> & { direction?: Partial<ConceptDirection> };
const c = (id: string, strategy: Concept['strategy'], idea: string, over: Over = {}): Concept => {
  const { direction: d, ...rest } = over;
  return { id, strategy, idea, headline: idea, direction: direction(Number(id.slice(1)) - 1, d), approach: 'free', borrows: [], newIdea: '', ...rest };
};
const three = (over: Over[] = []): Concept[] => [
  c('c1', 'metaphor', 'a', over[0]), c('c2', 'example', 'b', over[1]), c('c3', 'data', 'c', over[2]),
];
const themes = ['night', 'light', 'accent'];
const single = { format: 'single' as const, themes };

/** Vectors chosen per idea so the cosine is known exactly. */
const embedFrom = (byIdea: Record<string, number[]>) => async (texts: string[]) => texts.map((t) => byIdea[Object.keys(byIdea).find((k) => t.startsWith(k))!]!);
const far = embedFrom({ a: [1, 0, 0], b: [0, 1, 0], c: [0, 0, 1] });

/** One identical box per item, stacked: the wireframe every generic layout has. */
const STACKED = ['  HEADLINE', '+--------------------+', '| Step one           |', '+--------------------+', '+--------------------+', '| Step two           |', '+--------------------+', '+--------------------+', '| Step three         |', '+--------------------+'].join('\n');

describe('conceptsDiffer', () => {
  test('duplicate strategies or families are not ok', async () => {
    expect(await conceptsDiffer(three([{}, { strategy: 'metaphor' }]), far, single)).toEqual({ ok: false, reason: 'strategies must differ' });
    expect(await conceptsDiffer(three([{}, { direction: { family: 'type-poster' } }]), far, single)).toEqual({ ok: false, reason: 'families must differ (c1 and c2 are both type-poster)' });
  });

  test('two near-identical ideas (cosine 0.95) -> not ok naming the pair', async () => {
    const near = [0.95, Math.sqrt(1 - 0.95 ** 2), 0];
    expect(cosine([1, 0, 0], near)).toBeCloseTo(0.95, 6);
    const r = await conceptsDiffer(three(), embedFrom({ a: [1, 0, 0], b: near, c: [0, 0, 1] }), single);
    expect(r.reason).toBe('concepts c1 and c2 are too similar (0.95); make c2 a different idea');
  });

  test('similarity is judged on idea + headline, not on the direction', async () => {
    const seen: string[] = [];
    await conceptsDiffer(three([{ headline: 'Headline one' }]), async (t) => { seen.push(...t); return far(t); }, single);
    expect(seen[0]).toBe('a Headline one');
  });

  test('three different strategies, families and distinct ideas are ok', async () => {
    const r = await conceptsDiffer(three(), embedFrom({ a: [1, 0, 0], b: [0.87, Math.sqrt(1 - 0.87 ** 2), 0], c: [0, 0, 1] }), single);
    expect(r).toEqual({ ok: true, reason: null });
  });
});

describe('direction rules (vb4 P2.1)', () => {
  test('at least two different themes across the concepts', () => {
    const allNight = three([{}, { direction: { theme: 'night' } }, {}]);
    expect(conceptProblems(allNight, single)).toEqual(['use at least two different themes (every concept is "night")']);
  });

  test('a theme that is not one of the brand themes is named', () => {
    expect(conceptProblems(three([{ direction: { theme: 'dark' } }]), single)).toEqual(['c1: theme "dark" is not one of night, light, accent']);
  });

  test('at least one concept whose family is not grid or stacked-rows', () => {
    const generic = three([{ direction: { family: 'grid' } }, { direction: { family: 'stacked-rows' } }, { direction: { family: 'grid' } }]);
    expect(conceptProblems(generic, single)).toContain('at least one concept needs a family other than grid or stacked-rows');
    expect(conceptProblems(three([{ direction: { family: 'grid' } }, { direction: { family: 'stacked-rows' } }]), single)).toEqual([]);
  });

  test('every wireframe stacking one identical box per item is rejected; one different wireframe is enough', () => {
    const boxes = { direction: { wireframe: STACKED } };
    expect(conceptProblems(three([boxes, boxes, boxes]), single)).toEqual(['every wireframe stacks one identical box per item: at least one concept needs another structure']);
    expect(conceptProblems(three([boxes, boxes, {}]), single)).toEqual([]);
  });

  test('stacksIdenticalBoxes: three or more identical boxes in a row, with or without shared borders; not a list or a grid of two', () => {
    expect(stacksIdenticalBoxes(STACKED)).toBe(true);
    const shared = ['+------+', '| one  |', '+------+', '| two  |', '+------+', '| three|', '+------+'].join('\n');
    expect(stacksIdenticalBoxes(shared)).toBe(true);
    expect(stacksIdenticalBoxes(['HEADLINE', '- one', '- two', '- three'].join('\n'))).toBe(false);
    expect(stacksIdenticalBoxes(['+----+ +----+', '| a  | | b  |', '+----+ +----+'].join('\n'))).toBe(false);
    expect(stacksIdenticalBoxes(['+------+', '| one  |', '+------+', '+----------------+', '| two            |', '+----------------+'].join('\n'))).toBe(false);
  });

  test('image material only when the run can make images', () => {
    const image = { direction: { material: 'image' as const, imageBrief: 'A desk at dawn' } };
    expect(conceptProblems(three([image]), single)).toEqual(['c1: material "image" is not available in this run (no image generation); use type, icons, diagram or number']);
    expect(conceptProblems(three([image]), { ...single, images: 2 })).toEqual([]);
  });

  test('image concepts: at most what the run can still make, each with a brief; image-led needs a picture (vb4 P3.3)', () => {
    const image = (over = {}) => ({ direction: { material: 'image' as const, imageBrief: 'A desk at dawn', ...over } });
    expect(conceptProblems(three([image(), image()]), { ...single, images: 1 })).toEqual(['at most 1 concept may use material "image" (c1, c2 do)']);
    expect(conceptProblems(three([image({ imageBrief: null })]), { ...single, images: 2 })).toEqual(['c1: material "image" needs an imageBrief: what the picture shows']);
    expect(conceptProblems(three([{ direction: { family: 'image-led' } }]), { ...single, images: 2 })).toEqual(['c1: family "image-led" needs material "image"']);
    expect(conceptProblems(three([{ direction: { family: 'image-led' } }]), single)).toEqual(['c1: family "image-led" needs material "image", which it cannot have (no image generation)']);
  });

  test('settling keeps the first pictures the run can make; the rest use icons and a family nobody has (vb4 P3.3)', () => {
    const led = { direction: { family: 'image-led' as const, material: 'image' as const, imageBrief: 'A desk' } };
    const out = settleConcepts(three([led, led, led]), { ...single, images: 1 }).map((x) => [x.direction!.family, x.direction!.material, x.direction!.imageBrief]);
    expect(out).toEqual([['image-led', 'image', 'A desk'], ['annotated-object', 'icons', null], ['diagram', 'icons', null]]);
  });

  test('a concept without a direction (a v3 file) is named', () => {
    const [a, b, d] = three();
    const { direction: _d, ...bare } = a!;
    expect(conceptProblems([bare, b!, d!], single)).toContain('c1: the direction is missing');
  });
});

describe('hard rules', () => {
  test('the headline has at most 10 words', () => {
    expect(conceptProblems(three([{ headline: 'one two three four five six seven eight nine ten eleven' }]), single)).toEqual(['c1: the headline has 11 words; at most 10']);
  });

  test('every brief item is accounted for on a carousel page plan', () => {
    const items = ['No screens 1 hour before bed', 'Keep the room at 18 degrees', 'Same wake time every day'];
    const brief = { items, contentShape: 'list' as const };
    const plan = (...messages: string[]) => ({ pages: messages.map((message, i) => ({ role: i ? 'content' as const : 'cover' as const, message })) });
    const full = plan('Sleep better', 'Screens off before bed', 'A room at 18 degrees', 'Wake at the same time');
    const short = plan('Sleep better', 'Screens off before bed', 'Wake at the same time');
    expect(conceptProblems(three([full, full, short]), { format: 'carousel', brief, themes })).toEqual(['c3: the page plan leaves out brief items: "Keep the room at 18 degrees"']);
    expect(uncoveredItems(items, ['A list of habits'])).toEqual(items);
  });

  test('"three more" needs at least two families the user has not seen, or as many as are left', () => {
    const earlier = [c('c9', 'story', 'x', { direction: { family: 'type-poster' } }), c('c8', 'contrast', 'y', { direction: { family: 'timeline-path' } })];
    expect(conceptProblems(three(), { ...single, earlier })).toEqual([expect.stringMatching(/^at least 2 concepts need a family not shown before \(shown: type-poster, timeline-path\)/)]);
    expect(conceptProblems(three([{}, { direction: { family: 'diagram' } }]), { ...single, earlier })).toEqual([]);
    expect(conceptProblems(three(), { ...single, earlier, usable: ['type-poster', 'timeline-path', 'split'] })).toEqual([]);
  });

  test('settling: a block that cannot hold the items is drawn freely, an unknown theme becomes the default, an image direction uses icons', () => {
    const brief = { items: Array.from({ length: 7 }, (_, i) => `Tip ${i + 1}`), contentShape: 'list' as const };
    const bad = three([{ approach: 'block', block: 'timeline', direction: { theme: 'dark' } }, {}, { direction: { material: 'image', imageBrief: 'A desk' } }]);
    const rules = { ...single, brief, defaultTheme: 'night' };
    expect(conceptProblems(bad, rules)).toContain('c1: timeline holds at most 6 items; the brief has 7; use a block that fits or approach free');
    const settled = settleConcepts(bad, rules);
    expect(settled[0]).toMatchObject({ approach: 'free' });
    expect(settled[0]!.block).toBeUndefined();
    expect(settled[0]!.direction!.theme).toBe('night');
    expect(settled[2]!.direction).toMatchObject({ material: 'icons', imageBrief: null });
    expect(conceptProblems(settled, rules)).toEqual([]);
  });
});
