import { describe, expect, test } from 'vitest';
import { BrandWordsSchema, DesignSchema, firstBrand, OwnBrandInputSchema, signature, type BrandWords, type Design, type Node, type OwnBrand } from '@vb/schema';
import { apply } from './apply.ts';
import { brandParts, brandWordOps, knownWords, shownOps, signedAs, textOf } from './brand.ts';
import { numberOps, planSlides } from './slides.ts';
import { blank, comparable, find } from './testkit.ts';

const words = (w: Partial<BrandWords>): BrandWords => ({ name: '', handle: '', company: '', website: '', ...w });
const old = words({ name: 'Naplinc', handle: '@naplinc' });
const own = (w: Partial<BrandWords>, former: BrandWords[] = [old]): OwnBrand => ({ revision: 1, words: words(w), former });
const p = (id: string, text: string, more: object = {}): Node => ({ id, tag: 'p', runs: [{ text }], ...more }) as Node;
const box = (id: string, name: string, children: Node[], more: object = {}): Node => ({ id, tag: 'div', name, children, ...more }) as Node;
const deck = (...slides: Node[][]): Design => {
  const d = blank();
  return DesignSchema.parse({ ...d, format: { ...d.format, kind: 'carousel' }, nextId: 500, pages: slides.map((children, i) => ({ ...structuredClone(d.pages[0]!), id: `p${i + 1}`, root: { id: `r${i + 1}`, tag: 'div', children } })) });
};
const kinds = (d: Design, k = knownWords(own({ name: 'Ann Lee', handle: '@ann' }))) => brandParts(d, k).map((x) => `${x.id} ${x.kind}`);
const run = (d: Design, ops: Parameters<typeof apply>[1]) => { const out = apply(d, ops, { author: 'user' }); expect(out.skipped).toEqual([]); return out; };

/** The ways the agents and templates have drawn it so far. */
const drawn = () => deck(
  [p('t1', 'What Naplinc taught us', { role: 'headline' }), box('c1', 'Row', [p('a1', 'Naplinc', { name: 'Author' }), p('h1', '@naplinc', { name: 'Handle' })]), box('s1', 'Swipe cue', [p('s2', 'Swipe'), { id: 's3', type: 'icon', icon: 'tabler:arrow-right', size: 20, color: '$ink' } as Node])],
  [p('b1', 'Naplinc is a tool'), box('f2', 'Page footer', [{ id: 'f3', tag: 'p', name: 'Footer brand', children: [{ id: 'f4', tag: 'span', runs: [{ text: 'Naplinc ' }] }, { id: 'f5', tag: 'span', runs: [{ text: '@naplinc' }] }] } as Node, p('n2', '2')]), p('x2', '2')],
  [p('m3', '@someone'), p('n3', 'Naplinc  @naplinc', { name: 'Brand and handle' }), box('f6', 'Page footer', [p('n4', '03 / 03', { name: 'Page number' })])],
);

describe('finding the brand on slides', () => {
  test('whoever drew it, and nothing that only mentions it', () => {
    expect(kinds(drawn())).toEqual(['a1 name', 'h1 handle', 's1 swipe', 'f4 name', 'f5 handle', 'n2 page', 'n3 person', 'n4 page']);
  });
  test('by name and place when the words are unknown, in pairs or in a footer only', () => {
    const d = deck([box('a', 'Row', [p('n1', 'Test Person', { name: 'Author' }), p('n2', '@test', { name: 'Handle' })]), p('n3', 'Maria', { name: 'Author' })], [box('f', 'Signature', [p('n4', 'Test Person', { name: 'Author' })]), p('n5', '@test', { name: 'Mention' })]);
    expect(kinds(d)).toEqual(['n1 name', 'n2 handle', 'n4 name']);
  });
  test('a marked part is found whatever it says; one that was replaced is not', () => {
    expect(kinds(deck([p('n1', 'Anything', { brand: 'name' }), p('n2', 'Naplinc', { brand: 'replaced' }), box('n3', 'x', [p('n4', 'Naplinc')], { brand: 'replaced', hidden: true })]))).toEqual(['n1 name']);
  });
  test('a page number in a footer is found when it is called a number; the large number of a step is not', () => {
    expect(kinds(deck([p('n1', '1', { role: 'number' }), box('f', 'Page footer', [p('n2', '1', { role: 'number', name: 'Footer page number' })])]))).toEqual(['n2 page']);
  });
  test('with a company and no person, the drawn name is the company', () => {
    expect(kinds(drawn(), knownWords(own({ company: 'Acme', website: 'acme.com' })))).toEqual(expect.arrayContaining(['a1 company', 'h1 website', 'n3 firm']));
  });
  test('former names and the name of this carousel are known; special characters are plain text', () => {
    const k = knownWords(own({ name: 'A.*' }, [words({ name: '(old)' })]), [{ name: 'Made+For', handle: '' }]);
    expect(kinds(deck([p('n1', 'A.*'), p('n2', '(OLD)'), p('n3', 'made+for'), p('n4', 'Axx')]), k)).toEqual(['n1 name', 'n2 name', 'n3 name']);
  });
});

describe('new words', () => {
  const next = words({ name: 'Ann Lee', handle: '@ann' });
  test('every line changes, in its own look, without locks; one undo step takes it back', () => {
    const d = drawn();
    const out = run(d, brandWordOps(brandParts(d, knownWords(own(next))), next));
    expect(['a1', 'h1', 'f4', 'f5', 'n3', 't1', 'b1'].map((id) => textOf(find(out.design, id)))).toEqual(['Ann Lee', '@ann', 'Ann Lee ', '@ann', 'Ann Lee @ann', 'What Naplinc taught us', 'Naplinc is a tool']);
    expect(find(out.design, 'a1').locked).toBeUndefined();
    expect(find(out.design, 'a1').brand).toBe('name');
    expect(comparable(run(out.design, out.inverse).design)).toEqual(comparable(d));
    // The second time they are found by their mark alone.
    const later = words({ name: 'Bo', handle: '@bo' });
    const again = run(out.design, brandWordOps(brandParts(out.design, knownWords(own(later, []))), later, next));
    expect(textOf(find(again.design, 'f4'))).toBe('Bo ');
    expect(brandWordOps(brandParts(again.design, knownWords(own(later))), later)).toEqual([]);
  });
  test('two looks in one text stay', () => {
    const d = deck([p('n1', '', { runs: [{ text: 'Naplinc ', bold: true }, { text: '@naplinc', color: '$accent' }] })]);
    const out = run(d, brandWordOps(brandParts(d, knownWords(own(next))), next));
    expect(find(out.design, 'n1').runs).toEqual([{ text: 'Ann Lee ', bold: true }, { text: '@ann', color: '$accent' }]);
  });
  test('words that were taken away hide their part, and it comes back with them', () => {
    const d = drawn();
    const gone = words({ name: 'Ann Lee' });
    const a = run(d, brandWordOps(brandParts(d, knownWords(own(gone))), gone, old)).design;
    expect([find(a, 'h1').hidden, find(a, 'a1').hidden]).toEqual([true, undefined]);
    const b = run(a, brandWordOps(brandParts(a, knownWords(own(next))), next, gone)).design;
    expect([find(b, 'h1').hidden, textOf(find(b, 'h1'))]).toEqual([undefined, '@ann']);
  });
});

test('hidden and shown again, also inside a hidden box', () => {
  const d = deck([box('n1', 'Page footer', [p('n2', 'Naplinc')], { hidden: true })]);
  const parts = brandParts(d, knownWords(own({ name: 'Naplinc' })));
  expect(parts[0]!.hidden).toBe(true);
  const on = run(d, shownOps(d, parts, true)).design;
  expect(brandParts(on, knownWords(own({ name: 'Naplinc' })))[0]!.hidden).toBe(false);
  expect(shownOps(on, brandParts(on, knownWords(own({ name: 'Naplinc' }))), true)).toEqual([]);
});

test('the name the agents go on with', () => {
  expect(signedAs(drawn())).toBeNull();
  expect(signedAs(deck([p('n1', 'Ann Lee @ann', { brand: 'person' })]))).toEqual({ name: 'Ann Lee', handle: '@ann' });
  expect(signedAs(deck([p('n1', 'Ann Lee', { brand: 'person' })]))).toEqual({ name: 'Ann Lee', handle: '' });
  expect(signedAs(deck([p('n1', 'Ann', { brand: 'name', hidden: true }), p('n2', 'Acme', { brand: 'company' }), p('n3', 'acme.com', { brand: 'website' })]))).toEqual({ name: 'Acme', handle: 'acme.com' });
});

test('a free page number follows its slide, and a new slide gets the brand', () => {
  const free = (id: string, text: string) => p(id, text, { brand: 'page' });
  const d = deck([p('n1', 'Cover')], [free('n2', '2'), p('n3', 'Ann', { brand: 'name' })], [free('n4', '3')], [free('n5', '4')]);
  const plan = planSlides(d, { op: 'add', afterId: 'p2', as: 'px1' }, () => false);
  if (!plan.ok) throw new Error(plan.why);
  expect(plan.design.pages.map((x) => (x.root.children ?? []).filter((c) => c.brand).map(textOf))).toEqual([[], ['2', 'Ann'], ['3', 'Ann'], ['4'], ['5']]);
  expect(numberOps(d, d, () => false)).toEqual([]);
});

describe('what may be entered', () => {
  const ok = (w: Partial<BrandWords>) => BrandWordsSchema.safeParse(words(w));
  test('plain lines and websites', () => {
    expect(ok({ name: '  Ann \n Lee ', website: 'https://Acme.com/' }).data).toMatchObject({ name: 'Ann Lee', website: 'Acme.com' });
    expect(ok({ name: 'Zoë 李 👩‍💻', website: 'müller.de/team' }).success).toBe(true);
    for (const website of ['javascript:alert(1)', 'acme', 'a b.com', '<b>.com', 'data:text/html,x.y', 'user@acme.com']) expect(ok({ website }).success, website).toBe(false);
    for (const name of ['x'.repeat(41), 'Ann\u202Eeel', 'a\u0000b']) expect(ok({ name }).success).toBe(false);
  });
  test('nothing else, and the start is the name of brand.json', () => {
    expect(OwnBrandInputSchema.safeParse({ revision: 0, words: words({}), photo: { file: '../x' } }).success).toBe(false);
    const first = firstBrand({ name: 'Naplinc', handle: '@naplinc' });
    expect(signature(first)).toEqual({ name: 'Naplinc', handle: '@naplinc' });
    expect(signature(own({ company: 'Acme', website: 'acme.com' }))).toEqual({ name: 'Acme', handle: 'acme.com' });
  });
});
