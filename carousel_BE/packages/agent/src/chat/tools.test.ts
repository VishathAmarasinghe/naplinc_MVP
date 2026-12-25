import { join } from 'node:path';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { alternateOf, apply, backgroundOps, deepEqual, planSlides, readableOps, templateLookOps, withPattern, withPicture, type Scope } from '@vb/ops';
import { DECORATIONS, GRADIENTS, walkNodes, type AddPartArgs, type ArrangeStep, type BackgroundArgs, type Design, type ElementNode, type ImageNode, type Node, type Operation, type RunEvent } from '@vb/schema';
import { createIconIndex } from '@vb/assets';
import { brandKit } from '@vb/store';
import { firstBrand } from '@vb/schema';
import { PNG } from 'pngjs';
import { closeSharedMeasurer, REAL_WORKSPACE, testEnv, type TestEnv } from '../../test/helpers.ts';
import { said, submit, turn } from '../../test/team.ts';
import { testLibrary } from '../../test/templates.ts';
import type { FakeResponse } from '../models/fake.ts';
import type { ImageRequest } from '../models/image.ts';
import { readingCheck } from '../review/reading.ts';
import { measureDesign } from '../renderCtx.ts';
import type { Runtime } from '../runtime.ts';
import { cardOf } from '../template/cards.ts';
import { startProject } from '../template/start.ts';
import { handleChatMessage } from './handleMessage.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

/**
 * Every row of docs/carousel-frontend-plan.md 5.10 B, with a scripted model and the real browser: the chat does what the
 * panels do, in one undo step. That the same click gives the same slides is tested in the editor (e2e/chat-tools.spec.ts).
 */

const PICTURE = (() => { const p = new PNG({ width: 80, height: 60 }); p.data.fill(180); return PNG.sync.write(p); })();

let env: TestEnv;
let rt: Runtime;
let id: string;
let base: Design;
const chat: FakeResponse[] = [];
const paid: ImageRequest[] = [];

beforeAll(async () => {
  env = await testEnv({
    image: async (req) => { paid.push(req); return { png: PICTURE }; },
    route: (m) => {
      if (said(m.slice(0, 1)).includes('You change one finished carousel')) return chat.shift() ?? 'Done.';
      if (said(m).includes('# Reviewing a design')) return { ...(said(m).includes('Mode: make') ? { slides: [], character: 'not_asked' } : {}), scores: { hierarchy: 4, focus: 4, balance: 4, typography: 4, spacing: 4, polish: 4 }, findings: [], summary: 'Fine.' };
      if (said(m).includes('The carousel is finished.')) return submit();
      return undefined;
    },
  });
  rt = { ...env.rt, templates: testLibrary(), icons: await createIconIndex(join(REAL_WORKSPACE, 'icons', 'tabler')) };
  id = (await startProject(rt, (await rt.templates!.load('beige-line-art'))!, 'From a template', {})).id;
  base = await rt.store.loadDesign(id);
});
afterAll(async () => { await env?.cleanup(); await closeSharedMeasurer(); });

let n = 0;
type Answer = { design: Design; last: string; reply: string; events: RunEvent[]; versions: number };
/** One message to the carousel as it was first. Whatever it changed is one version, and one undo brings the slides back. */
async function ask(message: string, calls: FakeResponse[], opts: { change?: (d: Design) => Design; pictures?: string[]; pageId?: string; chatId?: string } = {}): Promise<Answer> {
  await rt.store.restoreVersion(id, 1);
  if (opts.change) await rt.store.saveVersion(id, opts.change(structuredClone(await rt.store.loadDesign(id))), { author: 'user' });
  const before = await rt.store.loadDesign(id);
  chat.splice(0, chat.length, ...calls);
  const events: RunEvent[] = [];
  const seen = env.fake.calls.length;
  await handleChatMessage(rt, { projectId: id, runId: `w${++n}`, message, selection: null, ...(opts.pictures ? { pictures: opts.pictures } : {}), ...(opts.pageId ? { pageId: opts.pageId } : {}), ...(opts.chatId ? { chatId: opts.chatId } : {}) }, { emit: (e) => { events.push(e); } });
  expect(events.filter((e) => e.type === 'error')).toEqual([]);
  const design = await rt.store.loadDesign(id);
  const versions = (await rt.store.getProject(id)).head - before.version;
  if (versions) {
    expect(versions).toBe(1);
    const back = (await rt.store.undo(id))!.design;
    expect({ ...back, version: 0, nextId: 0 }).toEqual({ ...before, version: 0, nextId: 0 });
  }
  const last = said(env.fake.calls.slice(seen).filter((m) => said(m.slice(0, 1)).includes('You change one finished carousel')).at(-1)!);
  return { design, last, reply: events.flatMap((e) => (e.type === 'message_delta' ? [e.text] : [])).join(''), events, versions };
}
const ids = () => base.pages.map((p) => p.id);
const all = (d: Design): Node[] => d.pages.flatMap((p) => [...walkNodes(p.root)]);
const byName = (d: Design, name: string) => d.pages.flatMap((p) => [...walkNodes(p.root)].filter((x) => x.name === name).map((node) => ({ pageId: p.id, node: node as ElementNode })));
const news = (d: Design, from = base) => { const had = new Set(all(from).map((x) => x.id)); return d.pages.flatMap((p) => (p.root.children ?? []).filter((c) => !had.has(c.id)).map((node) => ({ pageId: p.id, node: node as ElementNode }))); };
const boxOf = async (d: Design, pageId: string, node: string) => (await measureDesign(rt, id, d, [pageId]))[pageId]!.m.nodes.find((x) => x.id === node)!.box;
const byHand = (d: Design, ops: Operation[]): Design => { const r = apply(d, ops, { author: 'user' }); expect(r.skipped).toEqual([]); return r.design; };
const upload = async () => (await rt.store.saveAsset(id, { original: PICTURE, preview: PICTURE, ext: 'png' }, { mime: 'image/png', width: 800, height: 600, brightness: 0.4, alt: 'A baker' })).id;

const GROUND: BackgroundArgs = { summary: 'Background', asked: null, pageIds: null, color: null, gradient: null, pattern: null, texture: null, picture: null, onTop: null };
const PATTERN = { name: 'grid', color: null, strength: null, size: null, angle: null, fade: null } as const;
const PART: AddPartArgs = { summary: 'New part', kind: 'decoration', value: 'ring', pageIds: null, place: null, overEdge: false, x: null, y: null, width: null, height: null, angle: null, color: null, strength: null, layer: null };
const arrange = (steps: ArrangeStep[], asked: string | null = null) => turn('arrange', { summary: 'Arranged', asked, steps });

// ── Behind the slides ────────────────────────────────────────────────────────────────────────────────────────────

test('B2. "Use a grid background": the same layers as the click on the pattern, on all slides or one, with strength, size and fade', async () => {
  const grid = await ask('Use a grid background', [turn('background', { ...GROUND, pattern: PATTERN })]);
  const click = byHand(base, backgroundOps(base, (l) => withPattern(l, { type: 'pattern', color: '$ink', opacity: 0.15, pattern: 'grid' }), 'all'));
  expect(grid.design.pages.map((p) => p.background)).toEqual(click.pages.map((p) => p.background));
  const one = await ask('A light, large grid only on slide 2', [turn('background', { ...GROUND, pageIds: [ids()[1]!], pattern: { ...PATTERN, strength: 0.08, size: 2, fade: 'top-left', color: '$accent' } })]);
  expect(one.design.pages.filter((p, i) => !deepEqual(p.background, base.pages[i]!.background)).map((p) => p.id)).toEqual([ids()[1]]);
  expect(one.design.pages[1]!.background.at(-1)).toEqual({ type: 'pattern', pattern: 'grid', color: '$accent', opacity: 0.08, scale: 2, fade: 'top-left' });
  // Weaker afterwards: what is not named stays.
  const weaker = await ask('Weaker', [turn('background', { ...GROUND, pattern: { ...PATTERN, name: null, strength: 0.05 } })], { change: () => one.design });
  expect(weaker.design.pages[1]!.background.at(-1)).toEqual({ type: 'pattern', pattern: 'grid', color: '$accent', opacity: 0.05, scale: 2, fade: 'top-left' });
  const off = await ask('No grid', [turn('background', { ...GROUND, pattern: { ...PATTERN, name: 'none' } })], { change: () => click });
  expect(off.design.pages[0]!.background.some((l) => l.type === 'pattern')).toBe(true);
  const wish = await ask('No grid', [turn('background', { ...GROUND, asked: 'No grid', pattern: { ...PATTERN, name: 'none' } })], { change: () => click });
  expect(wish.design.pages.some((p) => p.background.some((l) => l.type === 'pattern'))).toBe(false);
});

test('B2. "A soft round glow behind the cover", paper, a colour, and what lies on top', async () => {
  const cover = ids()[0]!;
  const glow = await ask('A soft round glow behind the cover', [turn('background', { ...GROUND, pageIds: [cover], gradient: { name: 'glow-top', from: null, to: null, angle: null, shape: null, strength: 0.6 } })]);
  expect(glow.design.pages[0]!.background.find((l) => l.type === 'gradient')).toEqual({ ...GRADIENTS.find((g) => g.slug === 'glow-top')!.layer, opacity: 0.6 });
  expect(glow.design.pages[1]!.background).toEqual(base.pages[1]!.background);
  const paper = await ask('Paper with a grid under it', [turn('background', { ...GROUND, color: '#FFEECC', texture: { name: 'paper', color: null, strength: null, size: null }, pattern: PATTERN, onTop: 'texture' })]);
  expect(paper.design.pages[0]!.background.map((l) => l.type).slice(-2)).toEqual(['pattern', 'texture']);
  expect(paper.design.pages[0]!.background.find((l) => l.type === 'solid')).toMatchObject({ color: '#FFEECC' });
  expect((await ask('Red', [turn('background', { ...GROUND, color: 'red' })])).versions).toBe(0);
  expect((await ask('On slide 9', [turn('background', { ...GROUND, pageIds: ['p99'], color: '$accent' })])).last).toContain('There is no slide "p99"');
});

// ── Parts ────────────────────────────────────────────────────────────────────────────────────────────────────────

test('B3. "Put a big ring half off the page": a decoration, free in place, size, angle and strength, on one slide or on all as one part', async () => {
  const p2 = ids()[1]!;
  const ring = await ask('Put a big ring half off the page on slide 2', [turn('add_part', { ...PART, pageIds: [p2], width: 700, place: 'bottom-right', angle: 20, strength: 0.4, color: '$ink' })]);
  const [made, ...none] = news(ring.design);
  expect([made!.pageId, none.length, made!.node.name, made!.node.mine]).toEqual([p2, 0, 'Ring', undefined]);
  expect(made!.node).toMatchObject({ angle: 20, style: { opacity: '0.4' } });
  const box = await boxOf(ring.design, p2, made!.node.id);
  expect(box.x + box.w).toBeGreaterThan(1200);
  expect(box.y + box.h).toBeGreaterThan(1450);
  expect((made!.node.children![0] as ElementNode).attrs!.fill).toBe('$ink');
  const everywhere = await ask('A blob on every slide', [turn('add_part', { ...PART, value: 'blob-soft' })]);
  const parts = news(everywhere.design);
  expect(parts.map((x) => x.pageId)).toEqual(ids());
  expect(new Set(parts.map((x) => x.node.link)).size).toBe(1);
  expect(parts[0]!.node.link).toBeTruthy();
  const some = await ask('A star on 2 and 3', [turn('add_part', { ...PART, value: DECORATIONS[0]!.name, pageIds: ids().slice(1, 3) })]);
  expect(news(some.design).map((x) => x.pageId)).toEqual(ids().slice(1, 3));
  expect(new Set(news(some.design).map((x) => x.node.link)).size).toBe(1);
  expect((await ask('A dragon', [turn('add_part', { ...PART, value: 'dragon' })])).last).toContain('There is no decoration "dragon"');
});

test('B3. "Let an arrow run into the next slide", and a shape, an icon, a text and an emoji', async () => {
  const p2 = ids()[1]!;
  const arrow = await ask('Let an arrow run into the next slide', [turn('add_part', { ...PART, kind: 'arrow', value: null, pageIds: [p2], place: 'middle', overEdge: true })]);
  const node = news(arrow.design)[0]!.node;
  expect(node.over).toBe(true);
  const box = await boxOf(arrow.design, p2, node.id);
  expect([box.x < 1080, box.x + box.w > 1080]).toEqual([true, true]);
  for (const [over, test_] of [
    [{ kind: 'circle', value: null }, (x: ElementNode) => x.style?.['border-radius'] === '50%'],
    [{ kind: 'text', value: 'Read this twice' }, (x: ElementNode) => x.runs?.[0]?.text === 'Read this twice'],
    [{ kind: 'emoji', value: '🥐' }, (x: ElementNode) => x.runs?.[0]?.text === '🥐'],
    // By a word for the thing, and by its full name.
    [{ kind: 'icon', value: 'rocket' }, (x: ElementNode) => (x as unknown as { icon: string }).icon === 'tabler:rocket'],
    [{ kind: 'icon', value: 'tabler:rocket' }, (x: ElementNode) => (x as unknown as { icon: string }).icon === 'tabler:rocket'],
  ] as [Partial<AddPartArgs>, (x: ElementNode) => boolean][]) {
    const r = await ask('Add it', [turn('add_part', { ...PART, ...over, pageIds: [p2], x: 100, y: 900 })]);
    const [one] = news(r.design);
    expect(test_(one!.node), JSON.stringify(one)).toBe(true);
    expect((await boxOf(r.design, p2, one!.node.id)).x).toBeCloseTo(100, 0);
  }
});

test('B4. turn, scale, centre, behind the text, group, hide, lock, copy, mirror: each on the drawn slide', async () => {
  const p2 = ids()[1]!;
  const ring = byHand(base, [{ op: 'insert', parentId: base.pages[1]!.root.id, node: { id: 'ring1', tag: 'svg', name: 'Ring', attrs: { viewBox: '0 0 200 100' }, style: { position: 'absolute', left: '100px', top: '100px', width: '400px', height: '200px' }, children: [{ id: 'ring1a', tag: 'path', attrs: { d: 'M0 0H200V100Z', fill: '$accent' } }] } }]);
  const change = () => ring;
  const with_ = async (message: string, steps: ArrangeStep[], asked: string | null = message) => (await ask(message, [arrange(steps, asked)], { change })).design;
  const node = (d: Design) => byName(d, 'Ring')[0]!.node;
  expect(node(await with_('Turn it a little', [{ do: 'turn', ids: ['ring1'], angle: 8, more: true }])).angle).toBe(8);
  const large = await with_('A bit larger', [{ do: 'scale', ids: ['ring1'], by: 1.5 }]);
  expect(await boxOf(large, p2, 'ring1')).toMatchObject({ x: 0, y: 50, w: 600, h: 300 });
  const mid = await with_('Centre it', [{ do: 'align', ids: ['ring1'], edge: 'center', to: 'slide' }, { do: 'align', ids: ['ring1'], edge: 'middle', to: 'slide' }]);
  expect(await boxOf(mid, p2, 'ring1')).toMatchObject({ x: 340, y: 575 });
  const under = await with_('Behind the text', [{ do: 'layer', ids: ['ring1'], step: 'behind_words' }]);
  const order = under.pages[1]!.root.children!.map((c) => c.id);
  const words = under.pages[1]!.root.children!.find((c) => [...walkNodes(c)].some((x) => (x as ElementNode).runs?.length))!;
  expect(order.indexOf('ring1')).toBeLessThan(order.indexOf(words.id));
  const locked = await with_('Lock this', [{ do: 'lock', ids: ['ring1'] }]);
  expect(node(locked).pinned).toBe(true);
  expect(node(await with_('Hide it', [{ do: 'hide', ids: ['ring1'] }])).hidden).toBe(true);
  expect((node(await with_('Mirror it', [{ do: 'mirror', ids: ['ring1'] }])).children![0] as ElementNode).attrs!.transform).toContain('scale(-1 1)');
  const twice = await ask('One more', [arrange([{ do: 'duplicate', ids: ['ring1'] }])], { change });
  expect(news(twice.design, ring)).toHaveLength(1);
  const many = await with_('On all slides', [{ do: 'slides', ids: ['ring1'], pageIds: null }]);
  expect(byName(many, 'Ring').map((x) => x.pageId)).toEqual(ids());
  // What the user placed by hand stays unless they ask, and what they locked as a whole stays anyway.
  const side = await ask('Make slide 2 calmer', [arrange([{ do: 'strength', ids: ['ring1'], strength: 0.2 }])], { change: () => byHand(ring, [{ op: 'set', id: 'ring1', path: 'style.opacity', value: '0.9' }]) });
  expect(node(side.design).style!.opacity).toBe('0.9');
  const pinned = await ask('Turn it', [arrange([{ do: 'turn', ids: ['ring1'], angle: 45, more: false }], 'Turn it')], { change: () => byHand(ring, [{ op: 'set', id: 'ring1', path: 'pinned', value: true }]) });
  expect([pinned.versions, pinned.last.includes('locked as a whole by the user')]).toEqual([0, true]);
  expect((await ask('Turn it', [arrange([{ do: 'turn', ids: ['nope'], angle: 45, more: false }])])).last).toContain('there is no part "nope"');
});

// ── Brand ────────────────────────────────────────────────────────────────────────────────────────────────────────

test('B5. "Show my photo on the first and last slide" and "no page numbers"; without a brand the user hears where to enter it', async () => {
  const none = await ask('Put my name on it', [turn('brand', { summary: 'x', asked: null, steps: [{ do: 'use' }] })]);
  expect([none.versions, none.last.includes('Brand panel')]).toEqual([0, true]);
  const kit = brandKit(rt.store, firstBrand(rt.brand));
  await kit.save({ revision: (await kit.read()).revision, words: { name: 'Ann Lee', handle: '@annlee', company: '', website: '' }, colors: { bg: '#102030', ink: '#F5F5F5', accent: '#FFB000' } });
  await kit.setPicture('photo', { data: PICTURE, ext: 'png', mime: 'image/png', width: 80, height: 60, brightness: 0.7 });
  const ends = [ids()[0]!, ids().at(-1)!];
  const photo = await ask('Show my photo on the first and last slide', [turn('brand', { summary: 'Photo', asked: null, steps: [{ do: 'name_line', show: 'person', pageIds: ends }] })]);
  const photos = photo.design.pages.filter((p) => [...walkNodes(p.root)].some((x) => x.brand === 'photo' && !x.hidden)).map((p) => p.id);
  expect(photos).toEqual(expect.arrayContaining(ends));
  const pages = (d: Design) => d.pages.filter((p) => [...walkNodes(p.root)].some((x) => x.brand === 'page' && !x.hidden)).map((p) => p.id);
  const numbered = await ask('Page numbers on every slide', [turn('brand', { summary: 'Numbers', asked: null, steps: [{ do: 'sign', sign: 'page_number', on: true, pageIds: null }] })]);
  expect(pages(numbered.design)).toEqual(ids());
  const off = await ask('No page numbers', [turn('brand', { summary: 'No numbers', asked: 'No page numbers', steps: [{ do: 'sign', sign: 'page_number', on: false, pageIds: null }] })], { change: () => numbered.design });
  expect(pages(off.design)).toEqual([]);
  // B1: "use my brand colours".
  const look = await ask('Use my brand colours', [turn('brand', { summary: 'Colours', asked: null, steps: [{ do: 'look', pageIds: null }] })]);
  expect([look.design.tokens.bg, look.design.tokens.accent]).toEqual(['#102030', '#FFB000']);
});

// ── Templates ────────────────────────────────────────────────────────────────────────────────────────────────────

test('B6. "Make it look like the template ...": the look at once, as in the panel; its slides only open the view', async () => {
  const list = await rt.templates!.list();
  const other = list.find((t) => t.slug === 'navy-data-charts')!;
  const card = (await cardOf(rt, rt.templates!, other))!;
  const args = { summary: 'Look', asked: null, template: other.name, take: 'look', pageId: null };
  const look = await ask(`Make it look like the template ${other.name}`, [turn('use_template', args)]);
  let k = 0;
  const hand = byHand(base, templateLookOps(base, card.look, 'all' as Scope, { newId: () => `x${++k}` }));
  expect([look.design.tokens, look.design.fonts, look.design.theme]).toEqual([hand.tokens, hand.fonts, hand.theme]);
  expect(look.design.pages.map((p) => p.background)).toEqual(hand.pages.map((p) => p.background));
  const slides = await ask('Use its slides too', [turn('use_template', { ...args, take: 'slides' })]);
  expect(slides.versions).toBe(0);
  expect(slides.events.find((e) => e.type === 'template_view')).toEqual({ type: 'template_view', slug: other.slug, name: other.name });
  expect(slides.last).toContain('opens for the user after your answer');
  const what = await ask('Which templates are there?', [turn('use_template', { ...args, template: null })]);
  for (const t of list) expect(what.last).toContain(t.name);
  expect((await ask('Like Atlantis', [turn('use_template', { ...args, template: 'Atlantis' })])).last).toContain('There is no template "Atlantis"');
});

test('B11. "Shorten what does not fit": the texts that are too long are named; shorter ones fit; the view opens once', async () => {
  const title = [...walkNodes(base.pages[1]!.root)].find((x) => x.name === 'Title') as ElementNode;
  const long = 'The very long story of how a bakery on a small street sold out every morning';
  const change = (d: Design) => byHand(d, [{ op: 'setRuns', id: title.id, runs: [{ text: long }] }]);
  const view = turn('use_template', { summary: 'x', asked: null, template: 'black-mono-terminal', take: 'slides', pageId: null });
  const first = await ask('Its slides too', [view], { change });
  expect(first.last).toContain('Texts that do not fit as they are');
  expect(first.last).toContain('The very long story');
  const RUN = { mark: null, bold: null, italic: null, underline: null, strike: null, color: null, highlight: null };
  const short = turn('apply_edit', { summary: 'Shorter', asked: 'Shorten what does not fit', ops: [{ op: 'setRuns', id: title.id, runs: [{ text: 'A short title', ...RUN }] }] });
  const done = await ask('Shorten what does not fit', [view, short, view], { change });
  expect(done.last.slice(done.last.lastIndexOf('The before and after view'))).not.toContain('A short title');
  expect((byName(done.design, title.name!).find((x) => x.node.id === title.id)!.node.runs ?? [])[0]!.text).toBe('A short title');
});

// ── Slides, reading, pictures ────────────────────────────────────────────────────────────────────────────────────

test('B7. "Copy slide 3": the copy of the slide strip, with the numbers; an empty slide too', async () => {
  const p3 = ids()[2]!;
  const copy = await ask('Copy slide 3', [turn('edit_slides', { summary: 'Copied', asked: null, changes: [{ op: 'copy', pageId: p3 }] })]);
  const as = copy.design.pages[3]!.id;
  expect(copy.design.pages.map((p) => p.id)).toEqual([...ids().slice(0, 3), as, ...ids().slice(3)]);
  const { readSlides, isStepIn } = await import('../edit/carousel.ts');
  const saved = await readSlides(rt, id);
  const plan = planSlides(base, { op: 'duplicate', pageId: p3, as }, isStepIn(saved));
  if (!plan.ok) throw new Error(plan.why);
  const words = (d: Design) => d.pages.map((p) => [...walkNodes(p.root)].flatMap((x) => (x as ElementNode).runs?.map((r) => r.text) ?? []));
  expect(words(copy.design)).toEqual(words(plan.design));
  expect(copy.last).toContain(`New: slide 4 (${as})`);
  const empty = await ask('An empty slide after 2', [turn('edit_slides', { summary: 'Empty', asked: null, changes: [{ op: 'empty', afterPageId: ids()[1]! }] })]);
  expect(empty.design.pages).toHaveLength(base.pages.length + 1);
});

test('B8. "Make everything readable": the repair of the panel; the accent stays in its family', async () => {
  const text = [...walkNodes(base.pages[1]!.root)].find((x) => (x as ElementNode).runs?.length) as ElementNode;
  const faint = byHand(base, [{ op: 'set', id: text.id, path: 'style.color', value: '$bg' }]);
  const found = await readingCheck(rt, id, faint);
  expect(found.map((t) => t.nodeId)).toContain(text.id);
  const r = await ask('Make everything readable', [turn('make_readable', { summary: 'Readable', asked: 'Make everything readable', pageIds: null })], { change: () => faint });
  const hand = byHand(faint, readableOps(faint, found));
  expect((all(r.design).find((x) => x.id === text.id) as ElementNode).style!.color).toBe((all(hand).find((x) => x.id === text.id) as ElementNode).style!.color);
  expect((await readingCheck(rt, id, r.design)).map((t) => t.nodeId)).not.toContain(text.id);
});

test('B9. a picture sent with the message: behind the slide, as a part, or in the place of another one', async () => {
  const asset = await upload();
  const [p1, p2] = ids();
  const behind = await ask('Use this as the background of the cover', [turn('background', { ...GROUND, pageIds: [p1!], picture: { asset, cover: null, coverStrength: null, focusX: null, focusY: null } })], { pictures: [asset] });
  expect(behind.last.replaceAll('\\', '')).toContain(`${asset} "A baker", 800x600`);
  expect(behind.design.pages[0]!.background).toEqual(byHand(base, backgroundOps(base, (l) => withPicture(l, asset), { pageId: p1! })).pages[0]!.background);
  const placed = await ask('Put it on slide 2', [turn('add_part', { ...PART, kind: 'picture', value: asset, pageIds: [p2!], place: 'middle' })], { pictures: [asset] });
  const image = news(placed.design)[0]!.node as unknown as ImageNode;
  expect([image.type, image.asset]).toEqual(['image', asset]);
  const second = await upload();
  const other = await ask('Use this one instead', [arrange([{ do: 'picture', ids: [image.id], asset: second }], 'Use this one instead')], { change: () => placed.design, pictures: [second] });
  expect((news(other.design)[0]!.node as unknown as ImageNode).asset).toBe(second);
  expect((await ask('Use it', [turn('add_part', { ...PART, kind: 'picture', value: 'a_nope' })])).last).toContain('There is no picture "a_nope"');
});

test('B10. "Make a picture of a baker for the cover": the price comes first, and only a yes pays for it, once per message', async () => {
  const args = { brief: 'A baker at the oven at dawn.', shows: 'A baker at the oven', aspect: 'portrait', pageId: ids()[0]!, agreed: 'Make a picture of a baker for the cover' };
  const early = await ask('Make a picture of a baker for the cover', [turn('make_picture', args), 'That costs $0.06. It would show a baker at the oven. Shall I make it?']);
  expect([paid.length, early.versions, early.last.includes('Not made, nothing was paid')]).toEqual([0, 0, true]);
  const started = (await rt.store.listAssets(id));
  const chatId = await lastChat();
  const yes = await ask('Yes, please', [turn('make_picture', { ...args, agreed: 'Yes, please' }), turn('make_picture', { ...args, agreed: 'Yes, please' })], { chatId });
  expect(paid).toHaveLength(1);
  expect(paid[0]!.prompt).toContain('A baker at the oven at dawn.');
  expect(yes.last).toContain('one picture per message');
  const made = Object.values(await rt.store.listAssets(id)).filter((a) => !started[a.id]);
  expect(made).toHaveLength(1);
  expect(made[0]).toMatchObject({ rights: 'generated', alt: 'A baker at the oven' });
});
const lastChat = async (): Promise<string> => { const { listChats } = await import('./conversations.ts'); return (await listChats(rt.store, id))[0]!.id; };

test('several tools in one message are one version, and "every second slide" keeps to the code of the panel', async () => {
  const r = await ask('A grid and a ring on slide 2, every second slide in the accent colour', [
    turn('background', { ...GROUND, pattern: PATTERN }), turn('add_part', { ...PART, pageIds: [ids()[1]!] }),
    turn('restyle', { summary: 'Every second', asked: null, pageId: null, palette: null, everySecond: 'accent', theme: null, colors: null, fonts: null, sizes: null, line: null, corner: null }),
  ]);
  expect(r.versions).toBe(1);
  expect(news(r.design)).toHaveLength(1);
  expect(r.design.pages.map((p) => alternateOf(r.design, p))).toEqual(ids().map((_, i) => (i % 2 ? 'accent' : null)));
});
