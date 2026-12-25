import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { placeAt, templateSlides, type SlidePlace, type TemplateSlide } from '@vb/schema';
import { beforeAll, expect, test } from 'vitest';
import { keptSamples, loadTemplate, matchSlide, samplesOf, slidesFor, slotKind, type Match, type SlideWords, type Template } from './index.ts';

const root = fileURLToPath(new URL('../../../templates', import.meta.url));
let all: Template[];
beforeAll(async () => { all = await Promise.all(readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && !/^[._]/.test(d.name)).map((d) => loadTemplate(root, d.name))); });

let n = 0;
const piece = (text: string) => ({ ids: [`w${++n}`], text });
const words = (over: Partial<SlideWords> = {}): SlideWords => ({ head: piece('Write the timeline first'), labels: [], units: [], ...over });
const piecesOf = (w: SlideWords) => [w.head, ...w.labels, ...(w.step?.said ?? []), ...w.units.flatMap((u) => [u.title, u.text]), w.action, w.source].filter((p) => !!p);
const each = (fn: (t: Template, s: TemplateSlide, place: SlidePlace) => void) => { for (const t of all) for (const place of ['start', 'middle', 'end'] as const) for (const s of slidesFor(t, place)) fn(t, s, place); };

test('every place of every template has a rule; an unknown one is named', () => {
  expect(all.length).toBeGreaterThanOrEqual(18);
  for (const t of all) for (const s of templateSlides(t.info)) for (const [name, { author }] of Object.entries(s.slots)) if (!author) expect(() => slotKind(name), `${t.slug}/${s.id}`).not.toThrow();
  expect(() => slotKind('Sidebar')).toThrow('"Sidebar"');
});

test('in every layout every word is either in a place or named as left, once', () => {
  const long = 'A sentence that is much longer than any place on a slide could hold. '.repeat(8).trim();
  const cases = [
    words(), words({ units: [{ text: piece('One short sentence.') }] }), words({ units: [1, 2, 3, 4, 5, 6, 7].map((i) => ({ title: piece(`Point ${i}`), text: piece(`What point ${i} means`) })) }),
    words({ units: [{ text: piece(long) }], labels: [piece('Timeline'), piece('Example')], action: piece('Save this post'), source: piece('Source: a report') }),
    { labels: [], units: [{ text: piece('No title here') }] }, words({ step: { n: 2, of: 5, said: [piece('Step 2 of 5')] } }),
  ];
  each((t, s, place) => {
    for (const w of cases) {
      const m = matchSlide(s, place, w, samplesOf(t, s.id));
      const found = [...new Set([...m.placed.flatMap((p) => p.pieces), ...m.left].flatMap((p) => p.ids))].sort();
      // A title over several boxes is one text in parts; every other text has one place.
      const heads = m.placed.filter((p) => slotKind(p.slot).kind === 'head');
      if (heads.length && w.head) expect(heads.map((p) => p.text).join(' ').replace(/\s+/g, ' ')).toContain(w.head.text);
      const others = m.placed.filter((p) => !heads.includes(p)).flatMap((p) => p.pieces.flatMap((x) => x.ids));
      expect(new Set(others).size, `${t.slug}/${s.id}`).toBe(others.length);
      // A number that is said again by the layout's own number may go; no other word may.
      const said = new Set((w.step?.said ?? []).flatMap((p) => p.ids));
      const want = piecesOf(w).flatMap((p) => p!.ids).sort();
      expect(found.filter((id) => !said.has(id)), `${t.slug}/${s.id}`).toEqual(want.filter((id) => !said.has(id)));
      expect(new Set(m.placed.map((p) => p.slot)).size).toBe(m.placed.length);
      for (const p of m.placed) expect(Object.keys(s.slots), `${t.slug}/${s.id}`).toContain(p.slot);
    }
  });
});

test('no sample word of a template stays beside the words of the user', () => {
  each((t, s, place) => {
    const samples = samplesOf(t, s.id);
    const m: Match = matchSlide(s, place, words(), samples);
    for (const { slot } of keptSamples(s, place, m, samples)) expect(['sign', 'drawn'], `${t.slug}/${s.id}: ${slot}`).toContain(slotKind(slot).kind);
  });
});

test('a list costs less in a layout for lists, and a single sentence more', () => {
  const t = all.find((x) => x.slug === 'beige-line-art')!;
  const cost = (id: string, w: SlideWords) => matchSlide(slidesFor(t, 'middle').find((s) => s.id === id)!, 'middle', w, samplesOf(t, id)).cost;
  const list = words({ units: ['Alert routed late', 'Runbook out of date', 'No owner on call'].map((x) => ({ text: piece(x) })) });
  const one = words({ units: [{ text: piece('Turn every factor into an action item with one owner.') }], step: { n: 1, of: 3, said: [] } });
  expect(cost('middle-list', list)).toBeLessThan(cost('middle-step', list));
  expect(cost('middle-step', one)).toBeLessThan(cost('middle-list', one));
  expect(placeAt(0, 5)).toBe('start');
});
