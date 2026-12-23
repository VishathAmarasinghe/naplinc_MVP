import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import type { BaseMessage } from '@langchain/core/messages';
import { afterAll, expect, test, vi } from 'vitest';
import { DesignSchema, TEAM_LIMITS, type Design } from '@vb/schema';
import { closeSharedMeasurer, sharedMeasurer } from '../../../test/helpers.ts';
import {
  callsIn, designerCalls, draw, edit, goBack, LETTER, plan, queuedDesignerCalls, said, REVIEW, saveStory, saveFacts, submit, TAP_INPUT, tapPage, tapSlide, teamEnv, text, turn, words, write, type TeamEnv,
} from '../../../test/team.ts';
import { resumeRun, startRun } from '../../graph/runs.ts';
import type { FakeResponse } from '../../models/fake.ts';
import { teamGraph } from '../graph.ts';
import type { TeamState } from '../state.ts';
import { bestVersion, designSystem } from './turn.ts';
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

test('three directions, one drawn page, a look, a finished design: measured in a real browser', async () => {
  await designed([plan(), draw(), submit(), submit()], async ({ t, s, read }) => {
    expect(s.concepts.map((c) => [c.id, c.postType, c.headline])).toEqual([['c1', 'explainer', 'One tap feeds three places'], ['c2', 'statement', 'One tap feeds three places'], ['c3', 'comparison', 'One tap feeds three places']]);
    expect(await json(t, 'concepts/c2/concept.json')).toMatchObject({ mainVisual: 'The number 40 standing in rising water', whatItExplains: 'Everything hangs on one tap' });
    expect(read(0)).toContain('Give each direction its own footer as well');
    expect(read(1)).toContain('Direction c1: One tap in the middle with a pipe to each place');
    // Each direction plans its own footer, and its draft is told which.
    expect(s.concepts.map((c) => c.footer)).toEqual(['brand and handle under a thin line', 'a solid bar in the accent colour', 'the brand where the dry half ends']);
    expect(read(1)).toContain('Footer: brand and handle under a thin line');
    const seen = read(2);
    expect(seen).toContain('This is version 1.');
    expect(seen).toContain('Nothing blocks it.');
    expect(seen).toMatch(/n2 .*Headline.* · x 64–1016, y 80–/);
    expect(seen).toContain('image_url');
    expect(read(3)).toContain('Not yet: one hard look first.');
    const b = s.branches.c1!;
    expect(b).toMatchObject({ status: 'ready', concept: { id: 'c1' } });
    expect(b.reason).toBeUndefined();
    expect(s.drafts.c1).toMatchObject({ used: 1, submitted: true, stopped: 'done', draws: 1, lastReview: REVIEW });
    // The facts behind the words are the page's claims, and its source stands in the footer.
    expect(b.design!.claims).toMatchObject([{ factIds: ['f1'], sentence: 'One tap feeds three places' }, { factIds: ['f2'], sentence: 'Closed for a day, it saved 40 litres' }]);
    expect(DesignSchema.safeParse(await json(t, 'concepts/c1/design.json')).success).toBe(true);
    expect(await t.rt.store.readProjectFile(t.projectId, 'concepts/c1/render.png')).toBeTruthy();
    expect(t.events.filter((e) => (e.type === 'draft_updated' && e.branch === 'c1') || (e.type === 'concept_ready' && e.conceptId === 'c1')).map((e) => e.type)).toEqual(['draft_updated', 'concept_ready']);
  }, { real: true });
});

test('changed words and a missing required text block the page; an edit with the right words frees it', async () => {
  await designed([
    plan(), draw({ html: tapPage({ headline: 'One tap feeds your whole home', line: '' }) }), submit(),
    edit([{ op: 'setRuns', id: 'n2', runs: [{ text: 'One tap feeds three places', mark: null, bold: null, italic: null }] }, { op: 'insertHtml', parentId: 'n1', afterId: null, html: '<p data-name="Proof" data-role="body" style="position:absolute;left:64px;top:950px;width:952px;font-size:34px;line-height:1.35;color:var(--ink)">Closed for a day, it saved 40 litres</p>' }]),
    submit(), submit(),
  ], ({ s, read }) => {
    for (const seen of [read(2), read(3)]) {
      expect(seen).toContain('"One tap feeds your whole home" is not in the approved words');
      expect(seen).toContain('[t1] "Closed for a day, it saved 40 litres" must be on the page in full');
    }
    expect(read(3)).toContain('Refused: version 1 still has these problems.');
    expect(read(4)).toContain('Nothing blocks it.');
    expect(s.drafts.c1!.versions.map((v) => [v.n, v.by, v.from, v.blocked.length])).toEqual([[1, 'draw', null, 3], [2, 'edit', 1, 0]]);
  });
});

test('required words hidden in a background drawing do not count, and a sample needs its label', async () => {
  const sample = (label: string) => tapPage({ line: '<span>Closed for a day, it saved 40 litres</span>', body: `<div data-role="decoration" data-name="Back"><p data-name="Hidden" style="font-size:28px">Did you close it?</p></div>${label}` });
  const copy = { slide: { texts: [...tapSlide().texts, text('e1', 'Did you close it?', { kind: 'example' })] } };
  await designed([plan(), draw({ html: sample('') }), draw({ review: REVIEW, html: sample('<p data-name="Shown" style="font-size:28px">Did you close it?</p>') }), draw({ review: REVIEW, html: sample('<p data-name="Shown" style="font-size:28px">Did you close it?</p><p data-name="Tag" data-role="label" style="font-size:22px">Example</p>') }), submit(), submit()], ({ s, read }) => {
    expect(read(2)).toContain('[e1] "Did you close it?" must be on the page in full, in these words (part of it is missing or changed, or stands inside a decoration)');
    expect(read(3)).toContain('"Did you close it?" is made-up sample content');
    expect(s.drafts.c1!.versions.map((v) => v.blocked.length)).toEqual([1, 1, 0]);
    expect(read(4)).toContain('Labels of your own on the page: "Example"');
  }, { copy });
});

test('a large empty area is questioned once, then accepted with a reason', async () => {
  const html = tapPage().replace(/<svg.*<\/svg>\n/, '').replace('top:490px', 'top:1000px').replace('top:730px', 'top:1130px').replace('top:1000px;width:952px', 'top:860px;width:952px').replace('font-size:72px', 'font-size:34px');
  await designed([plan(), draw({ html }), submit(), submit(`${REVIEW} The space above the proof is deliberate: it is the silence of the closed tap.`)], ({ s, read }) => {
    expect(read(3)).toMatch(/Not yet: one hard look first\.[\s\S]*Also: .*px empty between/);
    expect(s.branches.c1!.status).toBe('ready');
    expect(s.drafts.c1!.versions[0]).toMatchObject({ blocked: [], gap: expect.stringContaining('px empty') as string });
  }, { real: true });
});

test('going back restores the earlier version exactly, and the page goes on from there', async () => {
  const red = (id: string) => edit([{ op: 'set', id, path: 'style.color', valueJson: '"#FF0000"' }]);
  await designed([plan(), draw(), red('n2'), goBack(1), red('n8'), goBack(1), submit(), submit()], async ({ t, s }) => {
    const v = (n: number) => json<Design>(t, `concepts/c1/versions/${n}/design.json`);
    expect(s.branches.c1!.design).toEqual(await v(1));
    expect(JSON.stringify(await v(2))).toContain('#FF0000');
    // Version 3 was made from version 1, without the change of version 2.
    expect(s.drafts.c1!.versions.map((x) => x.from)).toEqual([null, 1, 1]);
    expect(JSON.stringify(await v(3)).match(/#FF0000/g)).toHaveLength(1);
  });
});

test('out of steps: the last version that nothing blocks is used, not the last one', async () => {
  const wrong = (n: number) => edit([{ op: 'setRuns', id: 'n6', runs: [{ text: `Kitchen and cellar and attic ${n}`, mark: null, bold: null, italic: null }] }]);
  await designed([plan(), draw(), ...Array.from({ length: TEAM_LIMITS.draftSteps - 1 }, (_, i) => wrong(i))], ({ s, read }) => {
    expect(read(TEAM_LIMITS.draftSteps)).toContain('1 step left. Solve what is blocked, then submit your best version.');
    expect(s.drafts.c1).toMatchObject({ used: 1, submitted: false, stopped: 'steps' });
    expect(s.branches.c1).toMatchObject({ status: 'ready', reason: 'the designer ran out of steps' });
  });
});

test('a page that cannot be used, a review that says nothing and a fourth drawing are answered; nothing ends the draft', async () => {
  await designed([
    draw(), plan(), submit(), draw({ html: ' ' }), draw({ html: '<script>1</script>' }), draw(), draw({ review: 'Fine.' }), draw({ review: REVIEW }), draw({ review: REVIEW }), draw({ review: REVIEW }), submit('Good.'), submit(),
  ], ({ s, read }) => {
    expect(read(1)).toContain('Plan the three directions first');
    expect(read(3)).toContain('There is no page yet');
    expect(read(4)).toContain('Not drawn: html is empty');
    expect(read(5)).toContain('This did not count as a draw.');
    expect(read(7)).toContain('your review says too little');
    expect(read(10)).toContain('the page was drawn 3 times, which is the limit');
    expect(read(11)).toContain('your review says too little');
    expect(s.drafts.c1).toMatchObject({ draws: 3, used: 3, submitted: true });
  });
});

test('directions that are too alike come back with every reason; after the last try code settles them', async () => {
  const same = { postType: 'statement', theme: 'night', family: 'diagram', strategy: 'data', headlineId: 'h9' } as const;
  await designed([plan([same, same, same]), plan([same, same, same]), plan([same, same, same]), draw(), submit(), submit()], ({ s, read }) => {
    expect(read(1)).toContain('c1: "h9" is not an approved headline (h1)');
    expect(read(1)).toContain('use at least 2 post types');
    expect(s.concepts.map((c) => [c.id, c.headline])).toEqual(['c1', 'c2', 'c3'].map((id) => [id, 'One tap feeds three places']));
    expect(read(3)).toContain('Direction c1:');
    expect(s.branches.c1!.status).toBe('ready');
  });
});

test('a long headline that the user approved is no reason to refuse a direction', async () => {
  const long = 'One single tap in the cellar feeds the kitchen and the garden';
  const plain = { markedWords: '' };
  await designed([plan([plain, plain, plain]), draw({ html: tapPage({ headline: long }) }), submit(), submit()], ({ s }) => {
    expect(s.concepts[0]!.headline).toBe(long);
    expect(s.branches.c1!.status).toBe('ready');
  }, { edits: [{ id: 'h1', text: long }] });
});

test('a picture is made once, counted for the whole run and shown; without pictures the tool is not there', async () => {
  const png = new PNG({ width: 64, height: 64 });
  png.data.fill(200);
  let made = 0;
  const picture = () => turn('make_picture', { brief: 'Two hands closing a garden tap, seen from above, calm at the top' });
  const written = { prompt: 'Two hands closing a tap', alt: 'Two hands closing a tap', aspect: 'portrait' };
  await designed([plan(), picture(), written, picture(), written, picture(), draw(), submit(), submit()], ({ s, read }) => {
    expect(made).toBe(2);
    expect(read(2)).toContain('Made: image ');
    expect(read(2)).toContain('image_url');
    expect(read(4)).toContain('this post has no picture left');
    expect(s.drafts.c1!.pictures).toHaveLength(2);
  }, { image: async () => { made++; return { png: PNG.sync.write(png), usage: { input: 10, output: 10 } } as never; } });
});

test('a draft that breaks off keeps its best version; one without any page fails, and says why', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    await designed([plan(), draw(), new Error('model exploded')], ({ t, s }) => {
      // The draft keeps version 1; its polish is told why the draft ended, and submits it.
      expect(s.drafts.c1).toMatchObject({ used: 1, stopped: 'error', submitted: false, polish: { stopped: 'done', submitted: true, from: null } });
      expect(said(callsIn(t, 'polish', 'c1')[0]!.slice(-1))).toContain('The draft ended before you submitted it (the draft broke off); it stands at version 1.');
      expect(s.branches.c1).toMatchObject({ status: 'ready' });
    });
    await designed([plan(), ...Array.from({ length: TEAM_LIMITS.draftSteps }, () => 'I am thinking.')], ({ s }) => {
      expect(s.branches.c1).toMatchObject({ status: 'failed', reason: 'no page was made: the designer ran out of steps' });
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
  await designed([plan(), draw(), edit([{ op: 'set', id: 'n2', path: 'style.letter-spacing', valueJson: '-2px' }]), submit(), submit()], async ({ t, read }) => {
    // The owner removed the reference posts (2026-12-22): the directions are planned from the words alone.
    expect(JSON.stringify(designerCalls(t)[0]!.at(-1)!.content)).not.toContain('image_url');
    expect(said(designerCalls(t).flat())).not.toMatch(/posts by the studio|reference post/);
    expect(read(2)).toContain('The background is one flat colour');
    expect(read(3)).toContain('Done:');
    expect(JSON.stringify(await json(t, 'concepts/c1/versions/2/design.json'))).toContain('-2px');
    expect(read(4)).toContain('Not yet: one hard look first.');
    expect(await t.rt.store.readProjectFile(t.projectId, 'concepts/c1/versions/2/compare.png')).toBeNull();
    expect(await t.rt.store.readProjectFile(t.projectId, 'source/references/a.png')).toBeNull();
  }, { workspace });
  await t0.cleanup();
  await designed([plan(), ...Array.from({ length: TEAM_LIMITS.draftSteps - 2 }, () => goBack(9)), draw(), submit()], ({ s }) => {
    expect(s.drafts.c1).toMatchObject({ submitted: true });
  });
});

/** The pictures one model call shows: what the agent sees at that step. */
const imagesIn = (m: BaseMessage[]): number => m.reduce((n, x) => n + (Array.isArray(x.content) ? x.content.filter((p) => p.type === 'image_url').length : 0), 0);

test('moodboards on demand: read while planning, still in view in the draft, out of view after two other skills, then shown again; the page stays in view', async () => {
  const load = (name: string) => turn('load_skill', { name });
  await designed([
    load('middle-types'), load('nope'), plan(),
    load('middle-types'), draw(), load('title-types'), load('footer-types'), load('middle-types'), submit(), submit(),
  ], async ({ t, s, read }) => {
    const calls = queuedDesignerCalls(t);
    // The first read: the text, both boards attached, the pictures copied into the project.
    expect(read(1)).toContain('Skill middle-types, version 1.');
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
    expect(imagesIn(calls[7]!)).toBe(1 + 1 + 1); // middle is out: title, footer and the page are in
    expect(said(calls[7]!)).toContain('[middle-types moodboard 1 is out of view: load_skill middle-types again to see it]');
    // Read again when it is out of view: only the pictures come back, the older copies leave.
    expect(read(8)).toContain('You read middle-types at an earlier step: its text is above. Attached: middle-types moodboard 1 and middle-types moodboard 2.');
    expect(said(calls[8]!)).toContain('[middle-types moodboard 1: shown again further on]');
    expect(said(calls[8]!)).toContain('[title-types moodboard is out of view: load_skill title-types again to see it]');
    expect(imagesIn(calls[8]!)).toBe(2 + 1 + 1); // footer (1), middle again (2), the page
    expect(said(calls[8]!).match(/Skill middle-types, version 1\./g)).toHaveLength(1); // the text was given once
    expect(s.drafts.c1).toMatchObject({ submitted: true });
  });
});

test('three directions with one kind of background are refused; an unused lower page blocks the submit and says how to use it', async () => {
  const glow = { backgroundKind: 'light' } as const;
  const low = tapPage().replace(/top:1000px;width:952px;font-size:72px/, 'top:700px;width:952px;font-size:34px').replace(/<svg.*<\/svg>\n/, '').replace('top:490px', 'top:420px').replace('top:730px', 'top:560px');
  await designed([plan([glow, glow, glow]), plan(), draw({ html: low }), submit(), draw({ review: REVIEW }), submit(), submit()], ({ s, read }) => {
    expect(read(1)).toContain('each direction needs another kind of background (now light, light, light)');
    expect(read(4)).toMatch(/Refused: version 1 still has these problems\.[\s\S]*px of the usable area is empty above the footer \(at most 48px\) Use the height: make the main visual or the words larger/);
    expect(read(6)).toContain('Not yet: one hard look first.');
    expect(s.drafts.c1).toMatchObject({ submitted: true, draws: 2 });
    expect(s.drafts.c1!.versions.map((v) => v.blocked.length > 0)).toEqual([true, false]);
  }, { real: true });
});

test('which version a draft ends with', () => {
  const v = (n: number, blocked: number) => ({ n, blocked: Array.from({ length: blocked }, () => 'x') }) as PageVersion;
  expect(bestVersion({ versions: [v(1, 0), v(2, 0), v(3, 2)], current: 1 })!.n).toBe(1);
  expect(bestVersion({ versions: [v(1, 0), v(2, 0), v(3, 2)], current: 3 })!.n).toBe(2);
  expect(bestVersion({ versions: [v(1, 3), v(2, 1), v(3, 1)], current: 3 })!.n).toBe(3);
  expect(bestVersion({ versions: [], current: null })).toBeNull();
});

test('the system prompt is the same for every post, filled, with the skill in it, and not longer than the owner\'s version allows', async () => {
  const t = await teamEnv([]);
  try {
    const { text: system, version } = designSystem(t.rt);
    expect(version).toMatch(/^\d+\+art-direction@\d+\+footer-types@\d+\+middle-types@\d+\+title-types@\d+$/);
    expect(system).not.toContain('{{');
    // The moodboards are listed, never pasted in: the agent reads one when it decides it needs it.
    for (const skill of ['middle-types', 'title-types', 'footer-types']) expect(system).toContain(`- ${skill}: `);
    expect(system).not.toContain('Board 1: arrange items');
    for (const theme of ['night', 'light', 'accent']) expect(system).toContain(`(theme "${theme}"`);
    for (const part of ['| explainer |', 'width ÷ (0.55 × size)', 'At most 400 elements and 60 KB', 'radial-gradient']) expect(system).toContain(part);
    expect(t.rt.prompts.load('design_agent').text.length + t.rt.skills.load('art-direction').body.length).toBeLessThan(27_000); // 15,500 was the plan; the owner's rewrite (2026-12-22) is longer, and v4 adds the moodboards
  } finally { await t.cleanup(); }
});
