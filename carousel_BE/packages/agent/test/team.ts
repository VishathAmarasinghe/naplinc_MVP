import type { BaseMessage } from '@langchain/core/messages';
import type { Design, DrawPageArgs, EditPageArgs, PlanDirectionsArgs, RunEvent, SaveFactsArgs, SaveStorylineArgs, StyleLlm } from '@vb/schema';
import type { Measurer } from '@vb/measure/node';
import type { ImageImpl } from '../src/models/image.ts';
import type { SearchImpl } from '../src/models/search.ts';
import { FakeToolTurn, type FakeResponse, type FakeRoute } from '../src/models/fake.ts';
import { fakeMeasurer } from './fakeMeasurer.ts';
import { testEnv, type TestEnv } from './helpers.ts';

/** The two agents in tests: scripted turns on one small input. */

export const TAP_NOTES = 'One tap feeds the kitchen, the bath and the garden.\n\nWe closed it for a day and saved 40 litres.';
export const TAP_INPUT = { kind: 'notes' as const, text: TAP_NOTES };

type SlideArgs = SaveStorylineArgs['slides'][number];
type SlideText = SlideArgs['texts'][number];
export const text = (id: string, words: string, over: Partial<SlideText> = {}): SlideText => ({ id, text: words, kind: 'item', required: true, factIds: [], note: '', ...over });
export const title = (id: string, words: string, over: Partial<SlideArgs['title']> = {}): SlideArgs['title'] => ({ id, text: words, factIds: [], note: '', ...over });

/** Slide 2, the first content slide, which every look draws beside the cover: its title is h1, its texts t1, l1 and l2. */
export const tapSlide = (over: Partial<SlideArgs> = {}): SlideArgs => ({
  id: 'p2', job: 'point', message: 'One closed tap saves water in three places.', note: '', title: title('h1', 'One tap feeds three places', { factIds: ['f1'] }),
  texts: [text('t1', 'Closed for a day, it saved 40 litres', { factIds: ['f2'] }), text('l1', 'Kitchen', { kind: 'label' }), text('l2', 'Garden', { kind: 'label' })],
  groups: [{ name: 'places', textIds: ['l1', 'l2'], note: 'what the tap feeds' }],
  showable: [{ what: 'One tap with a pipe to each place', labelIds: ['l1', 'l2'], factIds: ['f1'], note: 'shows the reach of one tap' }], ...over,
});

/** A storyline every check accepts: cover, the tap, what happened, closing. `slide` changes slide 2. */
export const words = ({ slide, ...over }: Partial<SaveStorylineArgs> & { slide?: Partial<SlideArgs> } = {}): SaveStorylineArgs => ({
  audience: 'People who own a garden', coreMessage: 'One closed tap saves water in three places.', angle: 'one tap, three places', tone: 'plain, calm',
  contentShape: 'opinion', topicTags: ['Water'], promise: 'What the main tap decides', payoff: 'The reader looks for their own tap', coverOptions: [],
  slides: [
    { id: 'p1', job: 'cover', message: 'Hardly anybody thinks about the valve at the wall.', note: '', title: title('c1', 'Do you know your main tap?'), texts: [], groups: [], showable: [] },
    tapSlide(slide),
    { id: 'p3', job: 'story', message: 'We tried it ourselves and wrote down the result.', note: 'the proof', title: title('st', 'We shut the valve for a day', { factIds: ['f2'] }), texts: [], groups: [],
      showable: [{ what: 'A bucket filling up over the day', labelIds: [], factIds: ['f2'], note: '' }] },
    { id: 'p4', job: 'closing', message: 'Go and look for yours tonight.', note: '', title: title('cl', 'Find yours before the next holiday'), texts: [], groups: [], showable: [] },
  ],
  callToAction: null, postText: 'Do you know where your main tap is?\n\nWe closed ours for a day. The slides show what happened.', mustInclude: ['40 litres'], priorities: 'The one tap first. The litres may be small.', ...over,
});

export const facts = (over: Partial<SaveFactsArgs> = {}): SaveFactsArgs => ({
  facts: [
    { claim: 'One tap feeds three places', quote: 'One tap feeds the kitchen, the bath and the garden.', sourceId: 's1', paragraphId: 'p1' },
    { claim: 'A closed day saved 40 litres', quote: 'We closed it for a day and saved 40 litres.', sourceId: 's1', paragraphId: 'p2' },
  ],
  conflicts: [], sourceRoles: [{ sourceId: 's1', role: 'original' }], settle: [], ...over,
});

export const LETTER = 'This is for people with a garden who never think about their main tap. The surprise is that one tap feeds everything, so I would show the tap in the middle with a pipe to each place. The litres are proof, not the point, and may be small.';

export const turn = (name: string, args: unknown, thinking = '') => new FakeToolTurn([{ name, args }], '', thinking);
/** The words of slide 2 with these texts, for tests about a slide with several of them. */
export const saveTexts = (texts: SlideText[], over: Parameters<typeof words>[0] = {}) => saveStory({ ...over, slide: { ...over.slide, texts } });
export const saveFacts = (over?: Partial<SaveFactsArgs>) => turn('save_facts', facts(over));
export const saveStory = (over?: Parameters<typeof words>[0]) => turn('save_storyline', words(over));
export const write = (message = LETTER) => turn('message_designer', { message });

export const said = (m: BaseMessage[]) => m.map((x) => (typeof x.content === 'string' ? x.content : JSON.stringify(x.content))).join('\n');
/** The claim check: `flag` names the text ids it refuses; everything else claims nothing. */
export const claimRoute = (flag: Record<string, string> = {}): FakeRoute => (m) => {
  const all = said(m);
  if (!all.includes('You check the words of one carousel')) return undefined;
  const ids = /for these parts only \(code has judged the others\): ([^\n]*)\./.exec(all)![1]!.split(', ');
  return { texts: ids.map((partId) => ({ partId, reason: flag[partId] ?? 'makes no claim', verdict: flag[partId] ? 'unsupported' : 'framing', suggestion: null })), missingItems: [], mustIncludeMissing: [] };
};

const layer = (color: string): StyleLlm['backgrounds'][number]['layers'][number] => ({ type: 'solid', color, angle: null, from: null, to: null, gap: null, opacity: null, asset: null, focus: null, name: null, scale: null, fade: null });
/** A style sheet every check accepts, for the storyline above. */
export const style = (over: Partial<StyleLlm> = {}): StyleLlm => ({
  mood: 'calm, plain', theme: 'night', colors: { bg: '', ink: '', accent: '', accent2: '' },
  fonts: { heading: { family: 'Outfit', weight: 800 }, secondary: { family: 'Outfit', weight: 700 }, body: { family: 'Outfit', weight: 400 }, accent: { family: 'Outfit', weight: 700 } },
  sizes: { coverTitle: 136, title: 96, item: 48, body: 34, label: 32, number: 200 }, margin: 64, titleAlign: 'left', titleTop: 80, lineWidth: 8, corner: 24,
  drawing: 'filled shapes with thick pipes', pictures: 'none', footer: 'the brand on the left, the page number on the right',
  backgrounds: [{ use: 'every slide', ink: 'ink', layers: [layer('$bg')] }], running: null, closing: 'the cover\'s tap again, open',
  layouts: [{ name: 'picture under', use: 'one thing to see', sketch: '+----+\n| T  |\n| () |\n+----+' }, { name: 'text and picture', use: 'a story', sketch: '+----+\n| T  |\n|a ()|\n+----+' }],
  slides: [{ slideId: 'p2', layout: 'picture under', background: 'A', visual: 'one tap with a pipe to each place' }, { slideId: 'p3', layout: 'text and picture', background: 'A', visual: 'a bucket filling up' }], ...over,
});
const heading = (family: string, weight: number) => ({ ...style().fonts, heading: { family, weight } });

/** Three directions the rules accept, on the words above. */
export const directions = (over: Partial<PlanDirectionsArgs['directions'][number]>[] = []): PlanDirectionsArgs => ({
  directions: ([
    { idea: 'One tap in the middle with a pipe to each place', postType: 'explainer', strategy: 'mapping', family: 'diagram', style: style(), material: 'diagram', mainVisual: 'A large tap whose pipes reach two cards' },
    { idea: 'Forty litres fill the page like water in a glass', postType: 'statement', strategy: 'data', family: 'hero-number', style: style({ theme: 'light', fonts: heading('Poppins', 700) }), material: 'number', mainVisual: 'The number 40 standing in rising water' },
    { idea: 'A garden bed before and after the closed day', postType: 'comparison', strategy: 'contrast', family: 'split', style: style({ theme: 'accent', fonts: heading('Montserrat', 800) }), material: 'icons', mainVisual: 'Two halves, one wet and one dry, with one icon each' },
  ] as const).map((d, i) => ({
    ...d, headlineId: 'c1', whatItExplains: 'Everything hangs on one tap', backgroundKind: (['flat', 'light', 'colour-field'] as const)[i]!, textDesign: 'title 136, broken after "know"',
    markedWords: 'main tap', imageBrief: null, origin: { way: 'own' as const, leader: '', lenders: [], why: 'the idea needs a drawing of its own' }, wireframe: `+----+\n| ${i} |\n+----+`, ...over[i],
  })),
});

/** The footer a look plans in `style()`, as its designer draws it on slide 2. */
export const FOOTER = '<div data-name="Page footer" style="position:absolute;left:64px;top:1230px;width:952px;display:flex;justify-content:space-between"><p data-name="Brand" data-role="label" style="font-size:26px;color:var(--ink)">Naplinc</p><p data-name="Page number" data-role="label" style="font-size:26px;color:var(--ink)">2/4</p></div>';
const page = (inner: string) => `<div data-name="Page" style="position:relative;width:1080px;height:1350px">\n${inner}</div>`;
const headline = (words: string, top = 80, size = 96) => `<h1 data-name="Headline" data-role="headline" style="position:absolute;left:64px;top:${top}px;width:952px;font-size:${size}px;line-height:1.05;color:var(--ink)">${words}</h1>\n`;

/** Slide 2 with every required word of `words()`; `body` adds to it. */
export const tapPage = (over: { headline?: string; line?: string; body?: string; footer?: string } = {}): string => page(`${headline(over.headline ?? 'One tap feeds <span data-mark="accent">three places</span>')}<svg data-name="Pipes" viewBox="0 0 952 700" style="position:absolute;left:64px;top:360px;width:952px;height:700px"><circle cx="180" cy="350" r="170" fill="var(--accent)"/><path d="M350 350 L600 190 M350 350 L600 490" stroke="var(--accent)" stroke-width="8" fill="none"/></svg>
<p data-name="Kitchen" data-role="title" style="position:absolute;left:688px;top:520px;width:328px;font-size:48px;line-height:1.1;color:var(--ink)">Kitchen</p>
<p data-name="Garden" data-role="title" style="position:absolute;left:688px;top:820px;width:328px;font-size:48px;line-height:1.1;color:var(--ink)">Garden</p>
<p data-name="Proof" data-role="body" style="position:absolute;left:64px;top:1120px;width:952px;font-size:34px;line-height:1.35;color:var(--ink)">${over.line ?? 'Closed for a day, it saved 40 litres'}</p>${over.body ?? ''}${over.footer ?? FOOTER}`);

/** The other slides: a title and one drawing that fills the rest. */
const TITLES: Record<string, string> = { p1: 'Do you know your main tap?', p3: 'We shut the valve for a day', p4: 'Find yours before the next holiday' };
export const plainPage = (slideId: string, over: { headline?: string; body?: string } = {}): string => page(`${headline(over.headline ?? TITLES[slideId]!, 80, slideId === 'p1' ? 136 : 96)}<svg data-name="Tap" viewBox="0 0 952 740" style="position:absolute;left:64px;top:430px;width:952px;height:740px"><ellipse cx="476" cy="370" rx="270" ry="366" fill="var(--accent)"/></svg>${over.body ?? ''}`);
export const pageOf = (slideId: string) => (slideId === 'p2' ? tapPage() : plainPage(slideId));

export const REVIEW = 'The tap leads and the two places are easy to find. The proof line is clear at the bottom, and I would change nothing in the order.';
export const plan = (over?: Parameters<typeof directions>[0]) => turn('plan_directions', directions(over));
const LAYOUTS: Record<string, string> = { p1: 'cover', p2: 'picture under', p3: 'text and picture', p4: 'closing' };
/** Draws a slide: slide 2 unless the test names another. */
export const draw = ({ slideId = 'p2', ...over }: Partial<DrawPageArgs> = {}) => turn('draw_page', { slideId, review: '', outcome: 'first', expect: 'The tap leads and the places are found at once', goals: ['says that one tap feeds everything'], layoutPlan: 'headline, tap, proof', layout: LAYOUTS[slideId] ?? 'cover', background: 'A', html: pageOf(slideId), ...over });
export const cover = (over: Partial<DrawPageArgs> = {}) => draw({ slideId: 'p1', ...over });
export const edit = (ops: EditPageArgs['ops'], review = REVIEW, slideId = 'p2') => turn('edit_page', { slideId, review, outcome: 'better', expect: 'The proof line stands out', summary: 'Improve the page', ops });
export const submit = (review = REVIEW) => turn('submit_design', { review });
export const goBack = (version: number, slideId = 'p2') => turn('go_back', { slideId, version, review: REVIEW });
export const see = () => turn('see_carousel', { lookFor: 'do they belong together' });

const isDesigner = (m: BaseMessage[]) => said(m.slice(0, 1)).includes('You are a Senior Art Director and Lead Visual Designer');
const isContent = (m: BaseMessage[]) => said(m.slice(0, 1)).includes('content strategist and editor of a small design studio');
const textOf = (x: BaseMessage) => (typeof x.content === 'string' ? x.content : JSON.stringify(x.content));

type Stage = 'directions' | 'draft' | 'slide' | 'polish';
/** Where a design agent's call is: planning, a look, one more slide or the final review, by the last task it was given. */
export function stageOf(m: BaseMessage[]): { stage: Stage; concept: string | null; slide?: string } {
  for (const x of [...m].reverse()) {
    if (x.getType() !== 'human') continue;
    const t = textOf(x);
    const polish = /Final review of direction (c\d+)/.exec(t);
    if (polish) return { stage: 'polish', concept: polish[1]! };
    const slide = /Draw (\w+), slide \d+ of \d+, of the look the user picked[^]*?Direction (c\d+|edit-[\w-]+):/.exec(t);
    if (slide) return { stage: 'slide', concept: slide[2]!, slide: slide[1]! };
    const draft = /Now make this one direction[^]*?Direction (c\d+):/.exec(t);
    if (draft) return { stage: 'draft', concept: draft[1]! };
    if (t.includes('Plan three directions')) return { stage: 'directions', concept: null };
  }
  return { stage: 'directions', concept: null };
}
/** The draft a content agent's call answers for, by the designer's message it was given; null before the drafts. */
export function draftOfContent(m: BaseMessage[]): string | null {
  for (const x of [...m].reverse()) {
    if (x.getType() !== 'human') continue;
    const hit = /working on direction (c\d+)|The user picked direction (c\d+)/.exec(textOf(x));
    if (hit) return hit[1] ?? hit[2]!;
  }
  return null;
}

/**
 * The design agent, for tests about something else: plans, draws the pages above and submits them; a final review submits.
 * `queue`: these calls fall through to the queue (the directions and draft c1, for tests that script one draft).
 */
export const designerRoute = (queue = false): FakeRoute => (m) => {
  if (!isDesigner(m)) return undefined;
  const { stage, concept, slide } = stageOf(m);
  if (queue && (stage === 'directions' || (stage === 'draft' && concept === 'c1'))) return undefined;
  if (stage === 'directions') return plan();
  if (stage === 'polish') return submit();
  const task = m.map((x, i) => (x.getType() === 'human' && /Now make this one direction|of the look the user picked/.test(textOf(x)) ? i : -1)).reduce((x, i) => Math.max(x, i), 0);
  const drawn = m.slice(task).flatMap((x) => (x as { tool_calls?: { args: { slideId?: string } }[] }).tool_calls ?? []).map((c) => c.args.slideId);
  const next = (stage === 'slide' ? [slide!] : ['p1', 'p2']).find((id) => !drawn.includes(id));
  return next ? draw({ slideId: next }) : submit();
};

/**
 * Scripted agents inside looks, slides and the final review: each key's turns are used in order. Keys: `draft:c2`, `slide:p3`,
 * `polish:c1`, `content:c2` (the content agent answering in that draft or its polish). A key without turns left falls
 * through to the next route.
 */
export function scriptRoute(scripts: Record<string, FakeResponse[]>): FakeRoute & { left(): Record<string, number> } {
  const queues = new Map(Object.entries(scripts).map(([k, v]) => [k, [...v]]));
  const route = ((m: BaseMessage[]) => {
    let key: string | null = null;
    if (isDesigner(m)) { const { stage, concept, slide } = stageOf(m); key = concept ? `${stage}:${slide ?? concept}` : null; }
    else if (isContent(m)) { const c = draftOfContent(m); key = c ? `content:${c}` : null; }
    const q = key ? queues.get(key) : undefined;
    return q?.length ? q.shift() : undefined;
  }) as FakeRoute & { left(): Record<string, number> };
  route.left = () => Object.fromEntries([...queues].filter(([, q]) => q.length).map(([k, q]) => [k, q.length]));
  return route;
}

/** The other designer: finds one thing in a new look or slide, and nothing the second time or in the final review. */
export const FINDING = 'The tap floats: nothing shows what it feeds';
export const reviewerRoute: FakeRoute = (m) => {
  if (!said(m.slice(0, 1)).includes('# Reviewing a design') || !said(m).includes('Mode: make')) return undefined;
  const page = /(p\d+) \((?:cover|content|closing)\): /.exec(said(m.slice(1)))?.[1] ?? 'p2';
  const pass = said(m).includes('Your earlier findings') || said(m).includes('Stage: the whole carousel');
  const n = pass ? 4 : 3;
  return { slides: [{ pageId: page, drawing: 'thing', besideReference: 'equal', why: 'The tap is large.', fix: 'Run its pipes to the places.' }], character: 'not_asked', scores: { hierarchy: n, focus: n, balance: n, typography: n, spacing: n, polish: n }, summary: pass ? 'It holds together.' : 'Tidy, but the drawing says little.', findings: pass ? [] : [{ priority: 'P1', pageId: page, partId: null, problem: FINDING, fix: 'Run its pipes to the places.', needsUser: false }] };
};

export const both = (...routes: FakeRoute[]): FakeRoute => (m) => { for (const r of routes) { const a = r(m); if (a !== undefined) return a; } return undefined; };

export type TeamEnv = TestEnv & { sink: { emit(e: RunEvent): void } };
export async function teamEnv(queue: FakeResponse[], opts: {
  route?: FakeRoute; workspace?: string; design?: Design;
  /** The queue answers the design agent's directions and draft c1; the other drafts and every polish draw and submit. */
  designer?: 'queue'; measurer?: Measurer; image?: ImageImpl; ownFiles?: boolean;
  /** Scripted turns inside drafts, before the default design agent (see scriptRoute). */
  scripts?: FakeRoute;
  searchImpl?: SearchImpl;
} = {}): Promise<TeamEnv> {
  const e = await testEnv({ responses: queue, ...(opts.searchImpl ? { searchImpl: opts.searchImpl } : {}), ...(opts.ownFiles ? { ownFiles: true } : { measurer: opts.measurer ?? fakeMeasurer() }), ...(opts.image ? { image: opts.image } : {}), route: both(opts.route ?? claimRoute(), reviewerRoute, ...(opts.scripts ? [opts.scripts] : []), designerRoute(opts.designer === 'queue')), ...(opts.workspace ? { workspace: opts.workspace } : {}), ...(opts.design ? { design: opts.design } : {}) });
  return { ...e, sink: { emit: (ev) => { e.events.push(ev); } } };
}
/** The model calls of the content agent, without the claim check's. */
export const agentCalls = (e: TestEnv) => e.fake.calls.filter((m) => said(m).includes('content strategist and editor of a small design studio'));
/** The model calls of the design agent. */
export const designerCalls = (e: TestEnv) => e.fake.calls.filter(isDesigner);
/** The design agent's calls the queue answers with `designer: 'queue'`: the directions and draft c1, in order. */
export const queuedDesignerCalls = (e: TestEnv) => designerCalls(e).filter((m) => { const { stage, concept } = stageOf(m); return stage === 'directions' || (stage === 'draft' && concept === 'c1'); });
/** The design agent's calls in one stage of one look, e.g. ('polish', 'c2'), or for one slide: ('slide', 'p3'). */
export const callsIn = (e: TestEnv, stage: Stage, of: string) => designerCalls(e).filter((m) => { const at = stageOf(m); return at.stage === stage && (at.slide ?? at.concept) === of; });
