import { processUpload } from '@vb/assets';
import sharp from 'sharp';
import { afterAll, expect, test, vi } from 'vitest';
import { LENDERS_MAX, TEAM_LIMITS, walkNodes, type Design, type LookChoices, type PlanDirectionsArgs, type StyleSheet } from '@vb/schema';
import { closeSharedMeasurer, sharedMeasurer } from '../../../test/helpers.ts';
import { testLibrary, type Origin } from '../../../test/templates.ts';
import { callsIn, designerCalls, draw, LETTER, plainPage, plan, queuedDesignerCalls, REVIEW, said, saveFacts, saveStory, submit, TAP_INPUT, tapSlide, teamEnv, turn, write, type TeamEnv } from '../../../test/team.ts';
import { projectRuntime, recentLooks } from '../../look.ts';
import { startRun } from '../../graph/runs.ts';
import type { FakeResponse } from '../../models/fake.ts';
import type { RunInput } from '../../nodes/ingest.ts';
import { teamGraph } from '../graph.ts';
import type { TeamState } from '../state.ts';
import { mixProblems, originOf } from './templates.ts';

vi.setConfig({ testTimeout: 30_000 });
afterAll(closeSharedMeasurer);

/** The four ways to make a look (docs/carousel-plan.md 3.3), with the real templates, a scripted search and a scripted model. */

const ME: LookChoices = { name: 'Tap Works', handle: '@tapworks' };
const own: Origin = { way: 'own', leader: null, lenders: [], why: '' };
const from = (o: Partial<PlanDirectionsArgs['directions'][number]['origin']>) => ({ origin: { way: 'own' as const, leader: '', lenders: [], why: 'it fits the content', ...o } });
const LED = from({ way: 'template', leader: 'beige-line-art' });
const LENT = { from: 'navy-data-charts', slide: 'middle-number', part: 'the bar under the large number', why: 'it shows how much was saved' };
/** The words of the first content slide in the length a place of a template holds. */
const SHORT = tapSlide();
const find = (over: object = {}) => turn('find_templates', { what: 'templates', fits: 'four slides with one idea each', style: '', useCases: '', feel: '', contentShape: null, ...over });
const read = (template: string, slides: string[] = []) => turn('read_template', { template, slides });
const fill = (over: object = {}) => turn('fill_template', {
  slideId: 'p2', review: '', outcome: 'first', expect: 'The title leads', goals: ['shows the step'], template: 'beige-line-art', templateSlide: 'middle-step', layout: 'picture under',
  slots: [{ slot: 'Title', text: SHORT.title.text }, { slot: 'Body', text: SHORT.texts[0]!.text }], ...over,
});

async function made(turns: FakeResponse[], look: (r: { t: TeamEnv; s: TeamState; design: Design; read(n: number): string }) => Promise<void> | void, opts: { input?: Partial<RunInput>; library?: Parameters<typeof testLibrary>[0] | null; slide?: typeof SHORT; before?(t: TeamEnv): Promise<void>; real?: boolean; status?: string } = {}) {
  const t = await teamEnv([saveFacts(), saveStory({ slide: opts.slide ?? SHORT }), write(LETTER), ...turns], { designer: 'queue', ...(opts.real ? { measurer: await sharedMeasurer() } : {}) });
  if (opts.library !== null) t.rt.templates = testLibrary(opts.library ?? {});
  try {
    await opts.before?.(t);
    const { runId, status } = await startRun(t.rt, { projectId: t.projectId, input: { ...TAP_INPUT, ...opts.input }, mode: 'batch', sink: t.sink });
    expect(status, JSON.stringify(t.events.filter((e) => e.type === 'error'))).toBe('done');
    const s = (await teamGraph(t.rt).getState({ configurable: { thread_id: runId } })).values as TeamState;
    const answer = (n: number) => queuedDesignerCalls(t)[n]!.slice(-2).map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content))).join('\n');
    await look({ t, s, design: await t.rt.store.loadDesign(t.projectId), read: answer });
    expect(t.fake.remaining).toBe(0);
  } finally { await t.cleanup(); }
}
const textsOf = (d: Design, page: number) => [...walkNodes(d.pages[page]!.root)].flatMap((n) => ('runs' in n && Array.isArray(n.runs) ? [(n.runs as { text: string }[]).map((r) => r.text).join('')] : []));
const styleOf = async (t: TeamEnv) => JSON.parse((await t.rt.store.readProjectFile(t.projectId, 'source/style.json'))!.toString('utf8')) as StyleSheet;
const COVER = draw({ slideId: 'p1' });
const drawn = [COVER, draw(), submit(), submit()];

test('a template, filled: its style leads the sheet, the words stand in its places, the user\'s name in its row, and that row is the footer of all slides', async () => {
  await made([find(), plan([LED, {}, {}]), COVER, fill(), submit(), submit()], async ({ t, s, design, read: at }) => {
    expect(at(1)).toContain('Template "beige-line-art"');
    expect(at(1)).toContain('- middle-step (inner slide)');
    const { style, direction } = s.concepts[0]!;
    expect(style!.origin).toEqual({ way: 'template', leader: 'beige-line-art', lenders: [], why: 'it fits the content' });
    expect(style!.fonts.heading.family).toBe('DM Serif Display');
    expect(style!.sizes.title).toBe(88);
    expect(direction!.theme).toMatch(/^own/);
    // The words, the brand's name and nothing of the sample.
    const words = textsOf(design, 1);
    expect(words).toEqual(expect.arrayContaining([SHORT.title.text, SHORT.texts[0]!.text, 'Tap Works', '@tapworks']));
    expect(words.join(' ')).not.toMatch(/naplinc|Choose what/i);
    // One footer, on every content slide.
    for (const page of [1, 2]) expect([...walkNodes(design.pages[page]!.root)].filter((n) => n.name === 'Page footer')).toHaveLength(1);
    expect((await styleOf(t)).origin!.leader).toBe('beige-line-art');
    expect((await recentLooks(t.rt))[0]).toMatchObject({ leader: 'beige-line-art', titleFont: 'DM Serif Display' });
  }, { real: true, input: { look: ME } });
});

test('words longer than a place are refused with both lengths, never made smaller; an unknown place and a template of another look too', async () => {
  const LONG = 'A line that says far more than this small place on the slide was ever made to hold, and then goes on and on until nobody would read it at all';
  const slots = [{ slot: 'Title', text: LONG }, { slot: 'Nowhere', text: 'x' }];
  await made([find(), plan([LED, {}, {}]), COVER, fill({ slots }), fill({ template: 'pink-retro-windows' }), draw(), submit(), submit()], ({ s, read: at }) => {
    expect(at(4)).toContain(`"Title" holds`);
    expect(at(4)).toContain(`has ${LONG.length}`);
    expect(at(4)).toContain('there is no place "Nowhere"');
    expect(at(4)).toContain('Ask the content agent for shorter words with message_content');
    expect(at(4)).toContain('Never make the type smaller');
    expect(at(5)).toContain('this look uses "beige-line-art", not "pink-retro-windows"');
    expect(s.drafts.c1!.versions.filter((v) => v.slideId === 'p2')).toHaveLength(1);
  });
});

test('combined: one design leads, the borrowed part is named in the sheet and in the task, its HTML can be read, and later slides hear of it', async () => {
  await made([find({ what: 'slides', fits: 'one large number with a bar' }), read('navy-data-charts', ['middle-number']), plan([from({ way: 'combined', leader: 'beige-line-art', lenders: [LENT] }), {}, {}]), ...drawn], async ({ t, s, read: at }) => {
    expect(at(1)).toContain('"middle-number" of the template "navy-data-charts"');
    expect(at(1)).toContain('"type":"image_url"');
    expect(at(2)).toContain('```html');
    expect(at(2)).toContain('var(--accent)');
    expect(s.concepts[0]!.style!.origin).toMatchObject({ way: 'combined', leader: 'beige-line-art', lenders: [LENT] });
    expect(said(callsIn(t, 'draft', 'c1')[0]!)).toContain(`Borrowed from "navy-data-charts", slide middle-number: ${LENT.part}`);
    expect(said(callsIn(t, 'slide', 'p3')[0]!)).toMatch(/Made from: the template .{0,3}beige-line-art.{0,3} leads; borrowed: the bar under the large number/);
    expect(said(callsIn(t, 'polish', 'c1')[0]!)).toContain('does any of them look foreign beside the others');
  });
});

test('the rules of the mix: one own look, one template once, at most two lenders, nothing unknown, nothing the user had just now', () => {
  const id = (origin: Origin, i: number) => ({ id: `c${i + 1}`, origin });
  const led = (leader: string): Origin => ({ ...own, way: 'template', leader });
  const recent = [{ projectId: 'x', at: '', leader: 'beige-line-art', titleFont: 'Inter', colors: [], idea: '' }];
  expect(mixProblems([led('a'), led('b'), own].map(id), {}, [])).toEqual([]);
  expect(mixProblems([led('a'), led('b'), led('c')].map(id), {}, [])[0]).toContain('at least one look is your own design');
  expect(mixProblems([led('a'), led('a'), own].map(id), {}, [])[0]).toContain('two looks are led by the template "a"');
  expect(mixProblems([led('a'), own, own].map(id), { templates: 'only' }, [])[0]).toContain('c2, c3 are not');
  expect(mixProblems([own, own, own].map(id), { template: 'a' }, [])[0]).toContain('one look is led by it');
  expect(mixProblems([led('beige-line-art'), own, own].map(id), {}, recent)[0]).toContain('choose another');
  // The user may name the one they had.
  expect(mixProblems([led('beige-line-art'), own, own].map(id), { template: 'beige-line-art' }, recent)).toEqual([]);
});

test('an origin that cannot be used is settled to what can, and every reason is said', async () => {
  const lib = testLibrary();
  const t = (await lib.load('beige-line-art'))!, navy = (await lib.load('navy-data-charts'))!;
  const at = { loaded: new Map([[t.slug, t], [navy.slug, navy]]), allowed: true };
  const of = (o: Parameters<typeof from>[0]) => originOf(from(o) as never, 'c1', at);
  expect(of({ way: 'template', leader: 'nothing' })).toMatchObject({ origin: { way: 'own', leader: null }, problems: [expect.stringContaining('there is no template "nothing"')] });
  expect(of({ way: 'combined', leader: 'beige-line-art' }).problems[0]).toContain('names what is borrowed');
  expect(of({ lenders: [LENT, { ...LENT, slide: 'nope' }] })).toMatchObject({ origin: { way: 'combined', leader: null, lenders: [LENT] }, problems: [expect.stringContaining('has no slide "nope"')] });
  expect(of({ lenders: Array(LENDERS_MAX + 1).fill(LENT) }).origin.lenders).toHaveLength(LENDERS_MAX);
  expect(originOf(from({ way: 'template', leader: 'beige-line-art' }) as never, 'c1', { ...at, allowed: false })).toMatchObject({ origin: { way: 'own' }, problems: [expect.stringContaining('uses no templates')] });
});

test('the search does not answer: three designs of its own, and the run goes on', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  await made([find(), find({ what: 'slides' }), plan(), ...drawn], ({ s, read: at }) => {
    for (const n of [1, 2]) expect(at(n)).toContain('Go on without it: plan three designs of your own');
    expect(s.concepts.map((c) => c.style!.origin!.way)).toEqual(['own', 'own', 'own']);
  }, { library: { down: true } });
  warn.mockRestore();
});

test('templates tried three times against the rules: code settles one look to an own design', async () => {
  const three = plan(['beige-line-art', 'pink-retro-windows', 'dark-tape-labels'].map((leader) => from({ way: 'template', leader })));
  await made([find(), ...Array.from({ length: TEAM_LIMITS.directionSteps }, () => three), ...drawn], ({ s, read: at }) => {
    expect(at(2)).toContain('at least one look is your own design');
    expect(s.concepts.map((c) => c.style!.origin!.way)).toContain('own');
  });
});

test('"no templates" in the request, or chosen: none is offered, and a look that names one is refused', async () => {
  await made([find(), plan([LED, {}, {}]), plan(), ...drawn], ({ t, read: at }) => {
    expect(said(queuedDesignerCalls(t)[0]!)).toContain('The user wants no templates');
    expect(at(1)).toContain('This carousel uses no templates');
    expect(at(2)).toContain('this carousel uses no templates: make it your own design');
  }, { input: { kind: 'idea', text: `${TAP_INPUT.text} No templates please.` } });
});

test('the user\'s colours, fonts, name and handle hold for every look, every slide and later edits', async () => {
  const look: LookChoices = { colors: { bg: '#101418', ink: '#FFFFFF', accent: '#FFB400' }, fonts: { heading: { family: 'Lora', weight: 700 } }, ...ME };
  await made([find(), plan(), ...drawn], async ({ t, s, design }) => {
    expect(said(queuedDesignerCalls(t)[0]!)).toContain('their colours, on every look');
    for (const c of s.concepts) { expect(c.style!.tokens).toMatchObject({ bg: '#101418', accent: '#FFB400' }); expect(c.style!.fonts.heading.family).toBe('Lora'); }
    expect(design.theme).toMatch(/^own/);
    expect(said(designerCalls(t)[0]!.slice(0, 1))).toContain('Name: Tap Works. Handle: @tapworks');
    expect((await projectRuntime(t.rt, t.projectId)).brand).toMatchObject({ name: 'Tap Works', handle: '@tapworks' });
  }, { input: { look } });
});

test('the sample name of the templates blocks a slide of somebody else', async () => {
  const NAMED = plainPage('p1').replace('</div>', '<p data-name="Author" data-role="label" style="position:absolute;left:64px;top:60px">Naplinc</p></div>');
  await made([find(), plan(), draw({ slideId: 'p1', html: NAMED }), draw({ slideId: 'p1', review: REVIEW }), draw(), submit(), submit()], ({ s }) => {
    const [first, second] = s.drafts.c1!.versions.filter((v) => v.slideId === 'p1');
    expect(first!.blocked.join(' ')).toContain('is the name in the template\'s sample');
    expect(second!.blocked.join(' ')).not.toContain('sample');
  }, { input: { look: ME } });
});

test('the user\'s logo: the designer is told how to write it, a cover without it is not accepted, and it is the user\'s own file', async () => {
  const png = await sharp({ create: { width: 300, height: 100, channels: 4, background: '#CC2200' } }).png().toBuffer();
  const t = await teamEnv([saveFacts(), saveStory({ slide: SHORT }), write(LETTER), plan([{}, {}, {}]), draw({ slideId: 'p1' }), draw({ slideId: 'p1', html: plainPage('p1', { body: '<div data-name="Logo" data-image="a1" style="position:absolute;left:760px;top:64px;width:192px;height:64px"></div>' }) }), draw(), submit(), submit()], { designer: 'queue' });
  try {
    const up = await processUpload(png);
    const a = await t.rt.store.saveAsset(t.projectId, { original: up.original, preview: up.preview, ext: up.ext }, { mime: up.mime, width: up.width, height: up.height, brightness: up.brightness });
    expect(a.id).toBe('a1');
    await startRun(t.rt, { projectId: t.projectId, input: { ...TAP_INPUT, look: { ...ME, logo: { asset: a.id, width: 300, height: 100 } } }, mode: 'batch', sink: t.sink });
    const all = queuedDesignerCalls(t).map((m) => said(m)).join('\n');
    expect(all).toContain('data-image="a1"');
    expect(all).toContain("The user's logo is not on the cover");
  } finally { await t.cleanup(); }
});

test('the designer looks through the templates for every carousel: planning without looking is sent back and costs no try, twice at most', async () => {
  await made([plan(), find({ what: 'slides' }), plan(), ...drawn], ({ t, s, read: at }) => {
    const [first] = queuedDesignerCalls(t);
    expect(said(first!)).toContain('Start with find_templates, before plan_directions');
    expect(said(first!.slice(0, 1))).toContain('**Always look first.**');
    expect(at(1)).toContain('Not planned yet: look through the templates first');
    expect(at(2)).toContain('Take the idea, or borrow a part');
    // Ideas may be taken into a look of its own.
    expect(s.concepts.map((c) => c.style!.origin!.way)).toEqual(['own', 'own', 'own']);
  });
  await made([plan(), plan(), plan(), ...drawn], ({ s }) => { expect(s.concepts).toHaveLength(3); });
});

test('what makes the leading template itself stays in view, and the other designer holds the slides against its pictures', async () => {
  const KEEP = 'The thread across the slide edges';
  await made([find(), plan([LED, {}, {}]), COVER, fill(), draw({ review: REVIEW, outcome: 'same' }), submit(), submit()], ({ t, read: at }) => {
    expect(at(3)).toContain(`The template of this look is known by this: ${KEEP}`);
    expect(at(4)).toContain('What makes the template itself stays');
    const reviews = t.fake.calls.map((m) => said(m)).filter((x) => x.includes('# Reviewing a design') && x.includes('Stage: a new look'));
    const led = reviews.find((x) => x.includes(KEEP))!;
    expect(led).toContain('The last picture is the reference');
    // The two slides and the reference.
    expect(led.match(/"type":"image_url"/g)).toHaveLength(3);
    // A look of the designer's own is held against a template too, but owes it nothing.
    expect(reviews.some((x) => x.includes('No template leads this look') && x.includes('The last picture is the reference'))).toBe(true);
  });
});
