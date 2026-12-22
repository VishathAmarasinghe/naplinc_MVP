import type { BaseMessage } from '@langchain/core/messages';
import type { CopyText, Design, DrawPageArgs, EditPageArgs, FactsLlm, PlanDirectionsArgs, RunEvent, SaveCopyArgs } from '@vb/schema';
import type { Measurer } from '@vb/measure/node';
import type { ImageImpl } from '../src/models/image.ts';
import { FakeToolTurn, type FakeResponse, type FakeRoute } from '../src/models/fake.ts';
import { fakeMeasurer } from './fakeMeasurer.ts';
import { testEnv, type TestEnv } from './helpers.ts';

/** The two-agent system in tests: scripted turns of the content agent on one small input. */

export const TAP_NOTES = 'One tap feeds the kitchen, the bath and the garden.\n\nWe closed it for a day and saved 40 litres.';
export const TAP_INPUT = { kind: 'notes' as const, text: TAP_NOTES, format: 'single' as const };

export const text = (id: string, words: string, over: Partial<CopyText> = {}): SaveCopyArgs['headline'] => ({ id, text: words, kind: 'item', required: true, factIds: [], note: '', ...over });

export const words = (over: Partial<SaveCopyArgs> = {}): SaveCopyArgs => ({
  audience: 'People who own a garden', coreMessage: 'One closed tap saves water in three places.', angle: 'one tap, three places', tone: 'plain, calm',
  contentShape: 'opinion', topicTags: ['Water'], headline: text('h1', 'One tap feeds three places', { kind: 'headline' }), headlineOptions: [],
  texts: [text('t1', 'Closed for a day, it saved 40 litres', { factIds: ['f2'] }), text('l1', 'Kitchen', { kind: 'label' }), text('l2', 'Garden', { kind: 'label' })],
  groups: [{ name: 'places', textIds: ['l1', 'l2'], note: 'what the tap feeds' }],
  showable: [{ what: 'One tap with a pipe to each place', labelIds: ['l1', 'l2'], factIds: ['f1'], note: 'shows the reach of one tap' }],
  callToAction: null, mustInclude: ['40 litres'], priorities: 'The one tap first. The litres may be small.', ...over,
});

export const facts = (over: Partial<FactsLlm> = {}): FactsLlm => ({
  facts: [
    { claim: 'One tap feeds three places', quote: 'One tap feeds the kitchen, the bath and the garden.', sourceId: 's1', paragraphId: 'p1' },
    { claim: 'A closed day saved 40 litres', quote: 'We closed it for a day and saved 40 litres.', sourceId: 's1', paragraphId: 'p2' },
  ],
  conflicts: [], sourceRoles: [{ sourceId: 's1', role: 'original' }], ...over,
});

export const LETTER = 'This is for people with a garden who never think about their main tap. The surprise is that one tap feeds everything, so I would show the tap in the middle with a pipe to each place. The litres are proof, not the point, and may be small.';

export const turn = (name: string, args: unknown, thinking = '') => new FakeToolTurn([{ name, args }], '', thinking);
export const saveFacts = (over?: Partial<FactsLlm>) => turn('save_facts', facts(over));
export const saveCopy = (over?: Partial<SaveCopyArgs>) => turn('save_copy', words(over));
export const write = (message = LETTER) => turn('message_designer', { message });

export const said = (m: BaseMessage[]) => m.map((x) => (typeof x.content === 'string' ? x.content : JSON.stringify(x.content))).join('\n');
/** The claim check: `flag` names the text ids it refuses; everything else claims nothing. */
export const claimRoute = (flag: Record<string, string> = {}): FakeRoute => (m) => {
  const all = said(m);
  if (!all.includes('You check the words of one social post design')) return undefined;
  const ids = /for these parts only \(code has judged the others\): ([^\n]*)\./.exec(all)![1]!.split(', ');
  return { texts: ids.map((partId) => ({ partId, reason: flag[partId] ?? 'makes no claim', verdict: flag[partId] ? 'unsupported' : 'framing', suggestion: null })), missingItems: [], mustIncludeMissing: [] };
};

/** Three directions the rules accept, on the words above. */
export const directions = (over: Partial<PlanDirectionsArgs['directions'][number]>[] = []): PlanDirectionsArgs => ({
  directions: ([
    { idea: 'One tap in the middle with a pipe to each place', postType: 'explainer', strategy: 'mapping', family: 'diagram', theme: 'night', material: 'diagram', mainVisual: 'A large tap whose pipes reach two cards' },
    { idea: 'Forty litres fill the page like water in a glass', postType: 'statement', strategy: 'data', family: 'hero-number', theme: 'light', material: 'number', mainVisual: 'The number 40 standing in rising water' },
    { idea: 'A garden bed before and after the closed day', postType: 'comparison', strategy: 'contrast', family: 'split', theme: 'accent', material: 'icons', mainVisual: 'Two halves, one wet and one dry, with one icon each' },
  ] as const).map((d, i) => ({
    ...d, headlineId: 'h1', whatItExplains: 'Everything hangs on one tap', background: 'one flat colour, because the pipes carry the page', backgroundKind: (['flat', 'light', 'colour-field'] as const)[i]!, textDesign: 'headline 96, broken after "feeds"',
    markedWords: 'three places', footer: (['brand and handle under a thin line', 'a solid bar in the accent colour', 'the brand where the dry half ends'] as const)[i]!, imageBrief: null, wireframe: `+----+\n| ${i} |\n+----+`, ...over[i],
  })),
});

/** A page with every required word of `words()`; `body` adds to it. */
export const tapPage = (over: { headline?: string; line?: string; body?: string } = {}): string => `<div data-name="Page" style="position:relative;width:1080px;height:1350px">
<h1 data-name="Headline" data-role="headline" style="position:absolute;left:64px;top:80px;width:952px;font-size:120px;font-weight:800;line-height:1.05;color:var(--ink)">${over.headline ?? 'One tap feeds <span data-mark="accent">three places</span>'}</h1>
<svg data-name="Pipes" viewBox="0 0 952 480" style="position:absolute;left:64px;top:400px;width:952px;height:480px"><circle cx="160" cy="240" r="120" fill="var(--accent)"/><path d="M280 240 L600 120 M280 240 L600 360" stroke="var(--accent)" stroke-width="8" fill="none"/></svg>
<p data-name="Kitchen" data-role="title" style="position:absolute;left:688px;top:490px;width:328px;font-size:56px;font-weight:700;line-height:1.1;color:var(--ink)">Kitchen</p>
<p data-name="Garden" data-role="title" style="position:absolute;left:688px;top:730px;width:328px;font-size:56px;font-weight:700;line-height:1.1;color:var(--ink)">Garden</p>
<p data-name="Proof" data-role="body" style="position:absolute;left:64px;top:1000px;width:952px;font-size:72px;line-height:1.35;color:var(--ink-muted)">${over.line ?? 'Closed for a day, it saved 40 litres'}</p>${over.body ?? ''}</div>`;

export const REVIEW = 'The tap leads and the two places are easy to find. The proof line is clear at the bottom, and I would change nothing in the order.';
export const plan = (over?: Parameters<typeof directions>[0]) => turn('plan_directions', directions(over));
export const draw = (over: Partial<DrawPageArgs> = {}) => turn('draw_page', { review: '', layoutPlan: 'headline, tap, proof', html: tapPage(), background: [{ type: 'solid', color: '$bg', angle: null, from: null, to: null, gap: null, opacity: null, asset: null, focus: null }], ...over });
export const edit = (ops: EditPageArgs['ops'], review = REVIEW) => turn('edit_page', { review, summary: 'Improve the page', ops });
export const submit = (review = REVIEW) => turn('submit_design', { review });
export const goBack = (version: number) => turn('go_back', { version, review: REVIEW });

const isDesigner = (m: BaseMessage[]) => said(m.slice(0, 1)).includes('You are a Senior Art Director and Lead Visual Designer');
const isContent = (m: BaseMessage[]) => said(m.slice(0, 1)).includes('content strategist and editor of a small design studio');
const textOf = (x: BaseMessage) => (typeof x.content === 'string' ? x.content : JSON.stringify(x.content));

/** Where a design agent's call is: planning, a draft or a polish, by the last task it was given. */
export function stageOf(m: BaseMessage[]): { stage: 'directions' | 'draft' | 'polish'; concept: string | null } {
  for (const x of [...m].reverse()) {
    if (x.getType() !== 'human') continue;
    const t = textOf(x);
    const polish = /Polish direction (c\d+)/.exec(t);
    if (polish) return { stage: 'polish', concept: polish[1]! };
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
 * The design agent, for tests about something else: plans, draws the page above and submits it; a polish submits.
 * `queue`: these calls fall through to the queue (the directions and draft c1, for tests that script one draft).
 */
export const designerRoute = (queue = false): FakeRoute => (m) => {
  if (!isDesigner(m)) return undefined;
  const { stage, concept } = stageOf(m);
  if (queue && (stage === 'directions' || (stage === 'draft' && concept === 'c1'))) return undefined;
  if (stage === 'directions') return plan();
  if (stage === 'polish') return submit();
  return said(m.slice(-1)).includes('Now make this one direction') ? draw() : submit();
};

/**
 * Scripted agents inside drafts and polishes, by concept: each key's turns are used in order. Keys: `draft:c2`,
 * `polish:c1`, `content:c2` (the content agent answering in that draft or its polish). A key without turns left falls
 * through to the next route.
 */
export function scriptRoute(scripts: Record<string, FakeResponse[]>): FakeRoute & { left(): Record<string, number> } {
  const queues = new Map(Object.entries(scripts).map(([k, v]) => [k, [...v]]));
  const route = ((m: BaseMessage[]) => {
    let key: string | null = null;
    if (isDesigner(m)) { const { stage, concept } = stageOf(m); key = concept ? `${stage}:${concept}` : null; }
    else if (isContent(m)) { const c = draftOfContent(m); key = c ? `content:${c}` : null; }
    const q = key ? queues.get(key) : undefined;
    return q?.length ? q.shift() : undefined;
  }) as FakeRoute & { left(): Record<string, number> };
  route.left = () => Object.fromEntries([...queues].filter(([, q]) => q.length).map(([k, q]) => [k, q.length]));
  return route;
}

export const both = (...routes: FakeRoute[]): FakeRoute => (m) => { for (const r of routes) { const a = r(m); if (a !== undefined) return a; } return undefined; };

export type TeamEnv = TestEnv & { sink: { emit(e: RunEvent): void } };
export async function teamEnv(queue: FakeResponse[], opts: {
  route?: FakeRoute; workspace?: string; design?: Design;
  /** The queue answers the design agent's directions and draft c1; the other drafts and every polish draw and submit. */
  designer?: 'queue'; measurer?: Measurer; image?: ImageImpl; ownFiles?: boolean;
  /** Scripted turns inside drafts, before the default design agent (see scriptRoute). */
  scripts?: FakeRoute;
} = {}): Promise<TeamEnv> {
  const e = await testEnv({ responses: queue, ...(opts.ownFiles ? { ownFiles: true } : { measurer: opts.measurer ?? fakeMeasurer() }), ...(opts.image ? { image: opts.image } : {}), route: both(opts.route ?? claimRoute(), ...(opts.scripts ? [opts.scripts] : []), designerRoute(opts.designer === 'queue')), ...(opts.workspace ? { workspace: opts.workspace } : {}), ...(opts.design ? { design: opts.design } : {}) });
  return { ...e, sink: { emit: (ev) => { e.events.push(ev); } } };
}
/** The model calls of the content agent, without the claim check's. */
export const agentCalls = (e: TestEnv) => e.fake.calls.filter((m) => said(m).includes('content strategist and editor of a small design studio'));
/** The model calls of the design agent. */
export const designerCalls = (e: TestEnv) => e.fake.calls.filter(isDesigner);
/** The design agent's calls the queue answers with `designer: 'queue'`: the directions and draft c1, in order. */
export const queuedDesignerCalls = (e: TestEnv) => designerCalls(e).filter((m) => { const { stage, concept } = stageOf(m); return stage === 'directions' || (stage === 'draft' && concept === 'c1'); });
/** The design agent's calls in one stage of one draft, e.g. ('polish', 'c2'). */
export const callsIn = (e: TestEnv, stage: 'draft' | 'polish', concept: string) => designerCalls(e).filter((m) => { const at = stageOf(m); return at.stage === stage && at.concept === concept; });
