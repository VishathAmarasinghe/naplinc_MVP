import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import type { BaseMessage } from '@langchain/core/messages';
import { afterAll, expect, test, vi } from 'vitest';
import { DesignSchema, FOOTER_ZONE, MAX_GENERATED_IMAGES, SHEET_LIMITS, TEAM_LIMITS, walkNodes, type Design } from '@vb/schema';
import { closeSharedMeasurer, sharedMeasurer } from '../../../test/helpers.ts';
import {
  callsIn, cover, designerCalls, draw, edit, goBack, LETTER, plan, queuedDesignerCalls, said, REVIEW, saveStory, saveFacts, submit, TAP_INPUT, plainPage, style, tapPage, tapSlide, teamEnv, text, turn, words, write, type TeamEnv,
} from '../../../test/team.ts';
import { resumeRun, startRun } from '../../graph/runs.ts';
import type { FakeResponse } from '../../models/fake.ts';
import { teamGraph } from '../graph.ts';
import type { TeamState } from '../state.ts';
import { bestVersion } from './carousel.ts';
import { designSystem } from './turn.ts';
import type { PageVersion } from './state.ts';

vi.setConfig({ testTimeout: 30_000 });
afterAll(closeSharedMeasurer);

type Opts = Parameters<typeof teamEnv>[1] & { copy?: Parameters<typeof saveStory>[0]; real?: boolean; /** The user's changes on the words card. */ edits?: { id: string; text: string }[] };
/** A run from the notes to the finished draft, with the design agent's turns as given. */
async function designed(turns: FakeResponse[], look: (r: { t: TeamEnv; s: TeamState; read(n: number): string }) => Promise<void> | void, { copy, real, edits, ...opts }: Opts = {}): Promise<void> {
  const t = await teamEnv([saveFacts(), saveStory(copy), write(LETTER), ...turns], { designer: 'queue', ...(real ? { measurer: await sharedMeasurer() } : {}), ...opts });
  try {
    const started = await startRun(t.rt, { projectId: t.projectId, input: TAP_INPUT, mode: edits ? 'interactive' : 'batch', sink: t.sink });
    const { runId } = started;
    let { status } = edits ? await resumeRun(t.rt, runId, { kind: 'approve_copy', action: 'approve', version: 1, edits }, t.sink) : started;
    if (edits && status === 'interrupted') ({ status } = await resumeRun(t.rt, runId, { kind: 'pick_concept', action: 'pick', conceptId: 'c1' }, t.sink));
    expect(status, JSON.stringify(t.events.filter((e) => e.type === 'error'))).toBe('done');
    const s = (await teamGraph(t.rt).getState({ configurable: { thread_id: runId } })).values as TeamState;
    // What the agent read before its n-th call of the directions and draft c1: a tool's answer, or that and the note with its pictures.
    const read = (n: number) => queuedDesignerCalls(t)[n]!.slice(-2).map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content))).join('\n');
    await look({ t, s, read });
    expect(t.fake.remaining).toBe(0);
  } finally { await t.cleanup(); }
}
const json = async <T>(t: TeamEnv, file: string) => JSON.parse((await t.rt.store.readProjectFile(t.projectId, file))!.toString('utf8')) as T;

test('three looks, two drawn slides, a hard look, a finished carousel: measured in a real browser', async () => {
  await designed([plan(), cover(), draw(), submit(), submit()], async ({ t, s, read }) => {
    expect(s.concepts.map((c) => [c.id, c.postType, c.headline])).toEqual([['c1', 'explainer', 'Do you know your main tap?'], ['c2', 'statement', 'Do you know your main tap?'], ['c3', 'comparison', 'Do you know your main tap?']]);
    expect(await json(t, 'concepts/c2/concept.json')).toMatchObject({ mainVisual: 'The number 40 standing in rising water', whatItExplains: 'Everything hangs on one tap' });
    expect(read(0)).toContain('Each direction is one look for all 4 slides');
    expect(read(0)).toContain('Plan every slide from p2 to p3');
    expect(read(1)).toContain('Direction c1: One tap in the middle with a pipe to each place');
    // The style sheet goes along with the look, as code settled it.
    expect(s.concepts.map((c) => [c.style!.theme, c.style!.fonts.heading.family])).toEqual([['night', 'Outfit'], ['light', 'Poppins'], ['accent', 'Montserrat']]);
    for (const part of ['coverTitle 136, title 96', 'Footer: the brand on the left', 'p2 "picture under" on A: one tap with a pipe to each place', 'as one group named "Page footer"']) expect(read(1)).toContain(part);
    const seen = read(3);
    expect(seen).toContain('This is p2, version 1.');
    expect(seen).toContain('Nothing blocks it.');
    expect(seen).toMatch(/n10002 .*Headline.* · x 64–1016, y 80–/);
    expect(seen).toContain('image_url');
    expect(read(4)).toContain('Not yet: another designer looked at');
    const b = s.branches.c1!;
    expect(b).toMatchObject({ status: 'ready', concept: { id: 'c1' } });
    expect(b.reason).toBeUndefined();
    expect(s.drafts.c1).toMatchObject({ used: { p1: 1, p2: 1, p3: 1, p4: 1 }, plain: [], submitted: true, stopped: 'done', draws: 4, lastReview: REVIEW });
    // One design in the order of the storyline: every slide in its role, ids that never meet, the facts of each as its claims.
    const design = b.design!;
    expect(design.format.kind).toBe('carousel');
    expect(design.pages.map((p) => [p.id, p.role])).toEqual([['p1', 'cover'], ['p2', 'content'], ['p3', 'content'], ['p4', 'closing']]);
    const ids = design.pages.flatMap((p) => [...walkNodes(p.root)].map((n) => n.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(design.claims).toMatchObject([{ factIds: ['f1'], sentence: 'One tap feeds three places' }, { factIds: ['f2'], sentence: 'Closed for a day, it saved 40 litres' }, { factIds: ['f2'], sentence: 'We shut the valve for a day' }]);
    // The footer of slide 2 is on slide 3 too, with its own page number; the cover and the closing have none.
    expect(design.pages.map((p) => [...walkNodes(p.root)].filter((n) => n.name === 'Page number').map((n) => (n as unknown as { runs: { text: string }[] }).runs[0]!.text))).toEqual([[], ['2/4'], ['3/4'], []]);
    expect(b.reports.at(-1)!.items.filter((i) => i.severity === 'error' && i.check !== 'largestGap')).toEqual([]); // a gap is asked about, not blocked
    expect(DesignSchema.safeParse(await json(t, 'concepts/c1/design.json')).success).toBe(true);
    expect(await t.rt.store.readProjectFile(t.projectId, 'concepts/c1/render.png')).toBeTruthy();
    expect(JSON.parse((await t.rt.store.readSide(t.projectId, 'styles'))!.toString())).toEqual(s.concepts[0]!.style);
    expect(t.events.filter((e) => (e.type === 'draft_updated' && e.branch === 'c1') || (e.type === 'concept_ready' && e.conceptId === 'c1')).map((e) => e.type)).toEqual(['draft_updated', 'draft_updated', 'concept_ready', 'draft_updated', 'draft_updated']);
  }, { real: true });
});

test('changed words and a missing required text block the page; an edit with the right words frees it', async () => {
  await designed([
    plan(), cover(), draw({ html: tapPage({ headline: 'One tap feeds your whole home', line: '' }) }), submit(),
    edit([{ op: 'setRuns', id: 'n10002', runs: [{ text: 'One tap feeds three places', mark: null, bold: null, italic: null, underline: null, strike: null, color: null, highlight: null }] }, { op: 'insertHtml', parentId: 'n10001', afterId: null, html: '<p data-name="Proof" data-role="body" style="position:absolute;left:64px;top:1120px;width:952px;font-size:34px;line-height:1.35;color:var(--ink)">Closed for a day, it saved 40 litres</p>' }]),
    submit(), submit(),
  ], ({ s, read }) => {
    for (const seen of [read(3), read(4)]) {
      expect(seen).toContain('"One tap feeds your whole home" is not in the approved words');
      expect(seen).toContain('[t1] "Closed for a day, it saved 40 litres" must be on the page in full');
    }
    expect(read(4)).toContain('p2, version 1:');
    expect(read(5)).toContain('Nothing blocks it.');
    expect(s.drafts.c1!.versions.filter((v) => ['p1', 'p2'].includes(v.slideId)).map((v) => [v.n, v.by, v.from, v.blocked.length])).toEqual([[1, 'draw', null, 0], [1, 'draw', null, 3], [2, 'edit', 1, 0]]);
  });
});

test('required words hidden in a background drawing do not count, and a sample needs its label', async () => {
  const sample = (label: string) => tapPage({ line: '<span>Closed for a day, it saved 40 litres</span>', body: `<div data-role="decoration" data-name="Back"><p data-name="Hidden" style="font-size:28px">Did you close it?</p></div>${label}` });
  const copy = { slide: { texts: [...tapSlide().texts, text('e1', 'Did you close it?', { kind: 'example' })] } };
  await designed([plan(), cover(), draw({ html: sample('') }), draw({ review: REVIEW, html: sample('<p data-name="Shown" style="font-size:28px">Did you close it?</p>') }), draw({ review: REVIEW, html: sample('<p data-name="Shown" style="font-size:28px">Did you close it?</p><p data-name="Tag" data-role="label" style="font-size:22px">Example</p>') }), submit(), submit()], ({ s, read }) => {
    expect(read(3)).toContain('[e1] "Did you close it?" must be on the page in full, in these words (part of it is missing or changed, or stands inside a decoration)');
    expect(read(4)).toContain('"Did you close it?" is made-up sample content');
    expect(s.drafts.c1!.versions.filter((v) => v.slideId === 'p2').map((v) => v.blocked.length)).toEqual([1, 1, 0]);
    expect(read(5)).toContain('Labels of your own on the page: "Example"');
  }, { copy });
});

test('a large empty area is questioned once, then accepted with a reason', async () => {
  const html = tapPage().replace(/<svg.*<\/svg>\n/, '').replace('top:520px', 'top:980px').replace('top:820px', 'top:1060px');
  await designed([plan(), cover(), draw({ html }), submit(), submit(`${REVIEW} The space above the proof is deliberate: it is the silence of the closed tap.`)], ({ s, read }) => {
    expect(read(4)).toMatch(/Not yet: another designer looked at[\s\S]*Also: .*px empty between/);
    expect(s.branches.c1!.status).toBe('ready');
    expect(s.drafts.c1!.versions[1]).toMatchObject({ blocked: [], gap: expect.stringContaining('px empty') as string });
  }, { real: true });
});

test('going back restores the earlier version exactly, and the page goes on from there', async () => {
  const red = (id: string) => edit([{ op: 'set', id, path: 'style.color', valueJson: '"#FFFFFF"' }]);
  await designed([plan(), cover(), draw(), red('n10002'), goBack(1), red('n10008'), goBack(1), submit(), submit()], async ({ t, s }) => {
    const v = (n: number) => json<Design>(t, `concepts/c1/slides/2/versions/${n}/design.json`);
    expect(s.branches.c1!.design!.pages[1]).toEqual((await v(1)).pages[0]);
    expect(JSON.stringify(await v(2))).toContain('#FFFFFF');
    // Version 3 was made from version 1, without the change of version 2.
    expect(s.drafts.c1!.versions.filter((x) => x.slideId === 'p2').map((x) => x.from)).toEqual([null, 1, 1]);
    const colour = async (n: number, name: string) => ([...walkNodes((await v(n)).pages[0]!.root)].find((x) => x.name === name) as unknown as { style: { color: string } }).style.color;
    expect([await colour(2, 'Headline'), await colour(3, 'Headline'), await colour(3, 'Proof')]).toEqual(['#FFFFFF', '$ink', '#FFFFFF']);
  });
});

test('out of steps: the last version that nothing blocks is used, not the last one', async () => {
  const wrong = (n: number) => edit([{ op: 'setRuns', id: 'n10006', runs: [{ text: `Kitchen and cellar and attic ${n}`, mark: null, bold: null, italic: null, underline: null, strike: null, color: null, highlight: null }] }]);
  await designed([plan(), cover(), draw(), ...Array.from({ length: TEAM_LIMITS.draftSteps - 2 }, (_, i) => wrong(i))], ({ s, read }) => {
    expect(read(TEAM_LIMITS.draftSteps)).toContain('1 step left. Solve what is blocked, then submit your best versions.');
    expect(s.drafts.c1).toMatchObject({ used: { p1: 1, p2: 1 }, submitted: false, stopped: 'steps' });
    expect(s.branches.c1).toMatchObject({ status: 'ready' });
  });
});

test('a slide that cannot be used, a review that says nothing, a slide of somebody else and a drawing too many are answered; nothing ends the look', async () => {
  await designed([
    cover(), plan(), submit(), draw({ slideId: 'p3' }), draw({ html: ' ' }), draw({ html: '<script>1</script>' }), cover(), draw({ layout: 'three columns' }), draw(), draw({ review: 'Fine.' }),
    ...Array.from({ length: TEAM_LIMITS.fullDraws - 1 }, () => draw({ review: REVIEW })), submit(), submit(),
  ], ({ s, read }) => {
    expect(read(1)).toContain('Plan the three directions first');
    expect(read(3)).toContain('Not yet: p1, p2 are not drawn yet.');
    expect(read(4)).toContain('"p3" is not a slide you work on now. Yours: p1, p2.');
    expect(read(5)).toContain('Not drawn: html is empty');
    expect(read(6)).toContain('This did not count as a draw.');
    expect(read(8)).toContain('"three columns" is no layout for p2. Use "picture under", "text and picture".');
    expect(read(10)).toContain('your review says too little');
    expect(read(9 + TEAM_LIMITS.fullDraws)).toContain('Not drawn: your drawings are used up.');
    expect(s.drafts.c1).toMatchObject({ used: { p1: 1, p2: TEAM_LIMITS.fullDraws - 1 }, submitted: true });
  });
});

test('directions that are too alike come back with every reason; after the last try code settles them', async () => {
  const same: Parameters<typeof plan>[0] extends (infer D)[] | undefined ? D : never = { postType: 'statement', style: style(), family: 'diagram', strategy: 'data', headlineId: 'h9' };
  await designed([plan([same, same, same]), plan([same, same, same]), plan([same, same, same]), cover(), draw(), submit(), submit()], ({ s, read }) => {
    expect(read(1)).toContain('c1: "h9" is not an approved cover title (c1)');
    expect(read(1)).toContain('use at least 2 post types');
    expect(read(1)).toContain('each look needs another font for its titles (now Outfit, Outfit, Outfit)');
    expect(s.concepts.map((c) => [c.id, c.headline])).toEqual(['c1', 'c2', 'c3'].map((id) => [id, 'Do you know your main tap?']));
    expect(read(3)).toContain('Direction c1:');
    expect(s.drafts.c1!.submitted).toBe(true);
  });
});

test('a long headline that the user approved is no reason to refuse a direction', async () => {
  const long = 'One single tap in the cellar feeds the kitchen and the garden';
  const plain = { markedWords: '' };
  await designed([plan([plain, plain, plain]), cover({ html: plainPage('p1', { headline: long }) }), draw(), submit(), submit()], ({ s }) => {
    expect(s.concepts[0]!.headline).toBe(long);
    expect(s.branches.c1!.status).toBe('ready');
  }, { edits: [{ id: 'c1', text: long }] });
});

test('a picture is made once, counted for the whole run and shown; without pictures the tool is not there', async () => {
  const png = new PNG({ width: 64, height: 64 });
  png.data.fill(200);
  let made = 0;
  const picture = () => turn('make_picture', { brief: 'Two hands closing a garden tap, seen from above, calm at the top' });
  const written = { prompt: 'Two hands closing a tap', alt: 'Two hands closing a tap', aspect: 'portrait' };
  await designed([plan(), picture(), written, picture(), written, picture(), written, picture(), cover(), draw(), submit(), submit()], ({ s, read }) => {
    expect(made).toBe(MAX_GENERATED_IMAGES);
    expect(read(2)).toContain('Made: image ');
    expect(read(2)).toContain('image_url');
    expect(read(5)).toContain('this carousel has no picture left');
    expect(s.drafts.c1!.pictures).toHaveLength(MAX_GENERATED_IMAGES);
  }, { image: async () => { made++; return { png: PNG.sync.write(png), usage: { input: 10, output: 10 } } as never; } });
});

test('a look that breaks off keeps its best versions; one without its slides fails, and says why', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    await designed([plan(), cover(), draw(), new Error('model exploded')], ({ t, s }) => {
      expect(s.drafts.c1).toMatchObject({ used: { p1: 1, p2: 1 }, stopped: 'error', submitted: false, polish: { stopped: 'done', submitted: true } });
      expect(callsIn(t, 'polish', 'c1')).toHaveLength(1);
      expect(s.branches.c1).toMatchObject({ status: 'ready' });
    });
    await designed([plan(), cover(), ...Array.from({ length: TEAM_LIMITS.draftSteps - 1 }, () => 'I am thinking.')], ({ s }) => {
      expect(s.branches.c1).toMatchObject({ status: 'failed', reason: 'p2 was not made: the designer ran out of steps' });
    });
  } finally { error.mockRestore(); }
});

test('edits may give plain values; a flat background is named; no reference posts are shown, even when the workspace has some; the hard look is skipped when steps run out', async () => {
  const t0 = await teamEnv([]);
  const refs = join(t0.root, 'references');
  await mkdir(refs);
  const png = new PNG({ width: 1080, height: 1350 });
  png.data.fill(120);
  for (const n of ['a.png', 'b.png']) await writeFile(join(refs, n), PNG.sync.write(png));
  const workspace = t0.root;
  await designed([plan(), cover(), draw(), edit([{ op: 'set', id: 'n10002', path: 'style.letter-spacing', valueJson: '-2px' }]), submit(), submit()], async ({ t, read }) => {
    // The owner removed the reference posts (2026-12-22): the directions are planned from the words alone.
    expect(JSON.stringify(designerCalls(t)[0]!.at(-1)!.content)).not.toContain('image_url');
    expect(said(designerCalls(t).flat())).not.toMatch(/posts by the studio|reference post/);
    expect(read(3)).toContain('The background is one flat colour');
    expect(read(4)).toContain('Done:');
    expect(JSON.stringify(await json(t, 'concepts/c1/slides/2/versions/2/design.json'))).toContain('-2px');
    expect(read(5)).toContain('Not yet: another designer looked at');
    expect(await t.rt.store.readProjectFile(t.projectId, 'concepts/c1/slides/2/versions/2/compare.png')).toBeNull();
    expect(await t.rt.store.readProjectFile(t.projectId, 'source/references/a.png')).toBeNull();
  }, { workspace });
  await t0.cleanup();
  await designed([plan(), cover(), ...Array.from({ length: TEAM_LIMITS.draftSteps - 3 }, () => goBack(9)), draw(), submit()], ({ s }) => {
    expect(s.drafts.c1).toMatchObject({ submitted: true });
  });
});

/** The pictures one model call shows: what the agent sees at that step. */
const imagesIn = (m: BaseMessage[]): number => m.reduce((n, x) => n + (Array.isArray(x.content) ? x.content.filter((p) => p.type === 'image_url').length : 0), 0);

test('moodboards on demand: read while planning, still in view in the draft, out of view after two other skills, then shown again; the page stays in view', async () => {
  const load = (name: string) => turn('load_skill', { name });
  await designed([
    load('middle-types'), load('nope'), plan(),
    load('middle-types'), cover(), draw(), load('title-types'), load('footer-types'), load('middle-types'), submit(), submit(),
  ], async ({ t, s, read }) => {
    const calls = queuedDesignerCalls(t);
    // The first read: the text, both boards attached, the pictures copied into the project.
    expect(read(1)).toContain('Skill middle-types, version 2.');
    expect(read(1)).toContain('**These are references, not rules.**');
    expect(read(1)).toContain('Attached: middle-types moodboard 1 and middle-types moodboard 2.');
    expect(imagesIn(calls[1]!)).toBe(2);
    expect(await t.rt.store.readProjectFile(t.projectId, 'source/skills/middle-types/board-1.png')).toBeTruthy();
    expect(read(2)).toContain('There is no skill "nope". Your skills: footer-types, middle-types, title-types.');
    expect(s.concepts).toHaveLength(3); // two steps of reading cost no try
    // The draft goes on from the planning conversation: read there, still in view.
    expect(read(4)).toContain('You read middle-types at an earlier step: its text and its moodboard are still in view above.');
    expect(imagesIn(calls[4]!)).toBe(2);
    // The page and the boards are counted apart: two skills' boards and the page are in view together.
    expect(imagesIn(calls[5]!)).toBe(2 + 1); // the boards and the first page
    expect(imagesIn(calls[8]!)).toBe(1 + 1 + 2); // middle is out: title, footer and the page are in
    expect(said(calls[8]!)).toContain('[middle-types moodboard 1 is out of view: load_skill middle-types again to see it]');
    // Read again when it is out of view: only the pictures come back, the older copies leave.
    expect(read(9)).toContain('You read middle-types at an earlier step: its text is above. Attached: middle-types moodboard 1 and middle-types moodboard 2.');
    expect(said(calls[9]!)).toContain('[middle-types moodboard 1: shown again further on]');
    expect(said(calls[9]!)).toContain('[title-types moodboard is out of view: load_skill title-types again to see it]');
    expect(imagesIn(calls[9]!)).toBe(2 + 1 + 2); // footer (1), middle again (2), the page
    expect(said(calls[9]!).match(/Skill middle-types, version 2\./g)).toHaveLength(1); // the text was given once
    expect(s.drafts.c1).toMatchObject({ submitted: true });
  });
});

test('three directions with one kind of background are refused; an unused lower page blocks the submit and says how to use it', async () => {
  const glow = { backgroundKind: 'light' } as const;
  const low = tapPage().replace('top:1120px', 'top:700px').replace(/<svg.*<\/svg>\n/, '').replace('top:520px', 'top:420px').replace('top:820px', 'top:560px');
  await designed([plan([glow, glow, glow]), plan(), cover(), draw({ html: low }), submit(), draw({ review: REVIEW }), submit(), submit()], ({ s, read }) => {
    expect(read(1)).toContain('each direction needs another kind of background (now light, light, light)');
    expect(read(5)).toMatch(/p2, version 1:[\s\S]*px of the usable area is empty above the footer \(at most 72px\) Use the height: make the main visual or the words larger/);
    expect(read(7)).toContain('Not yet: another designer looked at');
    expect(s.drafts.c1).toMatchObject({ submitted: true, draws: 5 });
    expect(s.drafts.c1!.versions.filter((v) => v.slideId === 'p2').map((v) => v.blocked.length > 0)).toEqual([true, false]);
  }, { real: true });
});

test('which version a slide ends with', () => {
  const v = (n: number, blocked: number, slideId = 'p2') => ({ slideId, n, blocked: Array.from({ length: blocked }, () => 'x') }) as PageVersion;
  const best = (versions: PageVersion[], n?: number) => bestVersion({ versions, current: n ? { p2: n } : {} }, 'p2');
  expect(best([v(1, 0), v(2, 0), v(3, 2)], 1)!.n).toBe(1);
  expect(best([v(1, 0), v(2, 0), v(3, 2)], 3)!.n).toBe(2);
  expect(best([v(1, 3), v(2, 1), v(3, 1)], 3)!.n).toBe(3);
  // Another slide's versions are not its own.
  expect(best([v(1, 0, 'p1')])).toBeNull();
});

test('the system prompt is the same for every post, filled, with the skill in it, and not longer than the owner\'s version allows', async () => {
  const t = await teamEnv([]);
  try {
    const { text: system, version } = designSystem(t.rt);
    expect(version).toMatch(/^\d+\+carousel-design@\d+\+art-direction@\d+\+footer-types@\d+\+middle-types@\d+\+title-types@\d+$/);
    expect(system).not.toContain('{{');
    // The moodboards are listed, never pasted in: the agent reads one when it decides it needs it.
    for (const skill of ['middle-types', 'title-types', 'footer-types']) expect(system).toContain(`- ${skill}: `);
    expect(system).not.toContain('Board 1: arrange items');
    for (const theme of ['night', 'light', 'accent']) expect(system).toContain(`(theme "${theme}"`);
    for (const part of ['| explainer |', 'One hand swipes', 'At most 400 elements and 60 KB', 'radial-gradient', `y ${FOOTER_ZONE.top} to ${FOOTER_ZONE.bottom}`, `${SHEET_LIMITS.layoutsMin} to ${SHEET_LIMITS.layoutsMax} for the slides between`, `at least ${TEAM_LIMITS.reviewMinWords} words`, 'data-name="Page footer"']) expect(system).toContain(part);
    expect(t.rt.prompts.load('design_agent').text.length + t.rt.skills.load('art-direction').body.length + t.rt.skills.load('carousel-design').body.length).toBeLessThan(27_000);
  } finally { await t.cleanup(); }
});
