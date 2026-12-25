import { Annotation, END, isGraphBubbleUp, START, StateGraph, type LangGraphRunnableConfig } from '@langchain/langgraph';
import { TEAM_LIMITS, type Concept, type CostEntry, type RunError, type RunEvent, type TeamMessage , type Storyline } from '@vb/schema';
import { directionLine, thumbnailUrl } from '../graph/interrupts.ts';
import { RunStoppedError } from '../graph/stop.ts';
import type { GraphOptions } from '../graph/steps.ts';
import type { BranchState } from '../graph/types.ts';
import type { RunBudget } from '../models/budget.ts';
import type { Runtime } from '../runtime.ts';
import { observe } from '../trace/langfuse.ts';
import { TEAM_DRAFT, TEAM_POLISH, TEAM_SLIDE } from '../trace/names.ts';
import { diffStoryline, slideName } from './storyline.ts';
import type { ContentCtx } from './content/state.ts';
import { contentReply, type ContentReply } from './content/turn.ts';
import { assemble, atBest, bestVersion, plainSlide } from './design/carousel.ts';
import { judgedAgain, pageForContent, pictureOf, versionDir } from './design/page.ts';
import { currentOf, DESIGN_AGENT, forSlide, lookSlides, newWork, slideKey, type DesignCtx, type DesignWork, type DraftRecord, type DraftStop, type SlideRecord } from './design/state.ts';
import { carouselPicture, versionsKey } from './design/tools/carousel.ts';
import { designSystem, designTools, directionText, draftTask, polishTask, slideTask, STOPPED } from './design/turn.ts';
import { coverToRedraw, redrawTask } from './mix.ts';
import { inTurn } from './queue.ts';
import { templatesForTask } from './design/templates.ts';
import { designSkills, skillsReadIn } from './design/tools/skills.ts';
import { boardsInView, type ImageRef, type TalkMessage } from './history.ts';
import { agentTurn } from './loop.ts';
import { backgroundText, designerMessageText, lastFrom, nextMessageId, noReplyText, replyText, storylineText } from './messages.ts';
import type { DraftTalk, DraftWords, TeamState, TeamUpdate } from './state.ts';

/**
 * The designer at work (visual-builder/docs/two-agent-plan.md A3, B3; docs/carousel-plan.md phase 2): it works until it
 * submits, runs out, or writes to the content agent; then the content agent answers and the designer goes on. The same
 * graph makes a look (its cover and first content slide), each other slide of the picked look, and the final review of all
 * of them. Each works on its own copy of both conversations and of the words, so what runs at once cannot disturb each other.
 */

type Inbox = Extract<TalkMessage, { role: 'user' }>;
type Stage = DesignWork['stage'];

const last = <T>() => Annotation<T>();
const DraftAnnotation = Annotation.Root({
  designTalk: last<TalkMessage[]>(),
  contentTalk: last<TalkMessage[]>(),
  words: last<DraftWords>(),
  messages: last<TeamMessage[]>(),
  work: last<DesignWork>(),
  /** What the agent whose turn is next receives. */
  inbox: last<Inbox | null>(),
  next: last<'designer' | 'content' | 'done'>(),
  /** The designer's steps and time in this stage. */
  steps: last<number>(),
  ms: last<number>(),
  stopped: last<DraftStop | null>(),
  failure: last<string>(),
  costs: Annotation<CostEntry[]>({ reducer: (a, b) => a.concat(b), default: () => [] }),
});
type Draft = typeof DraftAnnotation.State;

const LIMITS: Record<Stage, { steps: number; ms: number }> = {
  draft: { steps: TEAM_LIMITS.draftSteps, ms: TEAM_LIMITS.draftMs },
  slide: { steps: TEAM_LIMITS.slideSteps, ms: TEAM_LIMITS.slideMs },
  polish: { steps: TEAM_LIMITS.polishSteps, ms: TEAM_LIMITS.polishMs },
};
const NO_TOOL = 'That reached nobody: you work through your tools. Use one now.';

type Env = { rt: Runtime; s: TeamState; conceptId: string; stage: Stage; budget: RunBudget; emit(e: RunEvent): void; opts: GraphOptions };

/** The run as the designer's tools see it in this look: with the look's own words. */
const viewOf = ({ s }: Pick<Env, 's'>, words: DraftWords): TeamState =>
  ({ ...s, storyline: words.storyline, facts: words.facts, sources: words.sources, conflicts: words.conflicts, dropped: words.dropped });
const designCtx = (env: Pick<Env, 'rt' | 's' | 'emit'>, words: DraftWords): DesignCtx => ({ rt: env.rt, s: viewOf(env, words), emit: env.emit });

/** The content agent answers what it was sent, in this look's own conversation and words; `text` is what the designer reads. It never throws for a broken-off answer. */
async function contentTurnOf(env: Env, d: Pick<Draft, 'contentTalk' | 'words' | 'messages' | 'work' | 'inbox'>, config: LangGraphRunnableConfig) {
  const { rt, s, conceptId, emit } = env;
  const ctx: ContentCtx = {
    rt, projectId: s.projectId, runId: s.runId, input: s.input, mode: s.mode, scenarioAnswer: s.scenarioAnswer, emit, fetch: env.opts.fetch,
    stage: env.stage === 'polish' ? 'polish' : 'draft', askLimit: d.words.askLimit, branch: conceptId,
  };
  const talk = [...d.contentTalk, ...(d.inbox ? [d.inbox] : [])];
  const spent = env.budget.scope();
  let r: ContentReply;
  try {
    r = await contentReply(ctx, d.words, talk, spent, config);
  } catch (err) {
    if (isGraphBubbleUp(err) || err instanceof RunStoppedError || config.signal?.aborted) throw err;
    const why = err instanceof Error ? err.message : String(err);
    console.error(`[content-agent] ${conceptId}`, err);
    emit({ type: 'error', error: { node: 'content_agent', branch: conceptId, message: why, retryable: false } });
    r = { talk, data: d.words, message: null, stopped: 'done', costs: spent.entries, open: [`the content agent broke off: ${why}`] };
  }
  const words: DraftWords = { ...d.words, ...r.data, storyline: r.data.storyline ?? d.words.storyline };
  const asked = lastFrom(d.messages, 'design');
  const reply: TeamMessage = {
    id: nextMessageId(d.messages), from: 'content', to: 'design', replyTo: asked?.id ?? null,
    text: r.message ?? noReplyText(r.stopped === 'cost' ? 'the run reached its cost cap' : r.stopped === 'done' ? 'its turn broke off' : 'it ran out of steps'),
  };
  emit({ type: 'agent_message', message: reply, branch: conceptId });
  const text = replyText(reply, { before: d.words.storyline, storyline: words.storyline, facts: words.facts, sources: words.sources, input: s.input, open: r.open, exchangesLeft: TEAM_LIMITS.exchanges - d.work.exchanges });
  return { contentTalk: r.talk, words, messages: [...d.messages, reply], text, costs: r.costs, stopped: r.stopped };
}

function draftGraph(env: Env) {
  const { rt, s, conceptId, emit } = env;
  const limits = LIMITS[env.stage];

  const designer = async (d: Draft, config: LangGraphRunnableConfig): Promise<Partial<Draft>> => {
    const ctx = designCtx(env, d.words);
    const system = designSystem(rt);
    const left = limits.steps - d.steps;
    if (left <= 0) return { next: 'done', stopped: d.stopped ?? 'steps', inbox: null };
    // What a broken-off turn had: its versions are saved, so the best of them is still a result.
    let work = d.work;
    const tools = designTools(ctx, system.version).map((t) => ({
      ...t, run: async (...at: Parameters<typeof t.run>) => { const a = await t.run(...at); work = { ...at[1], ...a.patch }; return a; },
    }));
    const spent = env.budget.scope();
    const t0 = Date.now();
    try {
      const out = await agentTurn<DesignWork>({
        rt, projectId: s.projectId, runId: s.runId, budget: spent, emit, branch: conceptId,
        agent: DESIGN_AGENT, node: 'design_agent', system: system.text, promptVersion: system.version, tools,
        maxSteps: left, lastSteps: 'Solve what is blocked, then submit your best versions.', noTool: NO_TOOL,
        time: { ms: Math.max(0, limits.ms - d.ms), steps: TEAM_LIMITS.lateSteps, text: 'Your time is up: finish now.' },
        sent: (w) => w.outbox?.text ?? (w.versions.length ? { submitted: w.submitted, slides: w.slides.map((id) => ({ id, version: w.current[id] ?? null, blocked: currentOf(w, id)?.blocked })) } : null),
        userCanEnd: env.stage === 'polish',
      }, { talk: [...d.designTalk, ...(d.inbox ? [d.inbox] : [])], work: { ...d.work, outbox: null } }, config);
      const done = { designTalk: out.talk, work: out.work, steps: d.steps + out.steps, ms: d.ms + Date.now() - t0 - out.waited, costs: out.costs, inbox: null };
      const outbox = out.stopped === 'done' && !out.work.submitted ? out.work.outbox : null;
      if (!outbox) return { ...done, stopped: out.stopped, next: 'done' };
      const message: TeamMessage = { id: nextMessageId(d.messages), from: 'design', to: 'content', replyTo: lastFrom(d.messages, 'content')?.id ?? null, text: outbox.text };
      emit({ type: 'agent_message', message, branch: conceptId });
      const page = await pageForContent(forSlide(ctx, outbox.slideId), out.work, outbox.parts);
      const text = designerMessageText(message, {
        storyline: d.words.storyline, facts: d.words.facts, sources: d.words.sources, input: s.input, concept: ctx.s.concepts.find((c) => c.id === conceptId)!,
        slideId: outbox.slideId, version: page.version, notOnPage: page.notOnPage, space: page.space, parts: page.parts, exchange: out.work.exchanges, stage: env.stage === 'polish' ? 'polish' : 'draft',
      });
      return { ...done, messages: [...d.messages, message], inbox: { role: 'user', text, ...(page.picture ? { images: [page.picture] } : {}) }, next: 'content' };
    } catch (err) {
      if (isGraphBubbleUp(err) || err instanceof RunStoppedError || config.signal?.aborted) throw err;
      const failure = err instanceof Error ? err.message : String(err);
      console.error(`[design-agent] ${conceptId}`, err);
      emit({ type: 'error', error: { node: 'design_agent', branch: conceptId, message: failure, retryable: false } });
      return { work, stopped: 'error', failure, next: 'done', inbox: null, costs: spent.entries, ms: d.ms + Date.now() - t0 };
    }
  };

  const content = async (d: Draft, config: LangGraphRunnableConfig): Promise<Partial<Draft>> => {
    const r = await contentTurnOf(env, d, config);
    const out: Partial<Draft> = { contentTalk: r.contentTalk, words: r.words, messages: r.messages, inbox: { role: 'user', text: r.text }, costs: r.costs };
    // A content agent stopped by the cost cap leaves nothing the designer could still pay for.
    return r.stopped === 'cost' ? { ...out, next: 'done', stopped: 'cost' } : { ...out, next: 'designer' };
  };

  return new StateGraph(DraftAnnotation)
    .addNode('designer', designer)
    .addNode('content', content)
    .addEdge(START, 'designer')
    .addConditionalEdges('designer', (d) => (d.next === 'content' ? 'content' : END), ['content', END])
    .addConditionalEdges('content', (d) => (d.next === 'designer' ? 'designer' : END), ['designer', END])
    // No checkpointer option: it uses the run's, so a draft continues where it stopped.
    .compile();
}

/** Each designer turn and each answer is a graph step; a few more for the edges. */
const RECURSION = 4 * (TEAM_LIMITS.exchanges + 1) + 4;

const runDraft = (env: Env, start: Draft, config: LangGraphRunnableConfig): Promise<Draft> =>
  draftGraph(env).invoke(start, { ...config, recursionLimit: RECURSION }) as Promise<Draft>;

const reasonOf = (out: Pick<Draft, 'work' | 'stopped' | 'failure'>): string =>
  (out.work.submitted ? '' : [STOPPED[(out.stopped ?? 'steps') as keyof typeof STOPPED], out.failure].filter(Boolean).join(': '));
const stillWrong = (w: DesignWork): string => w.slides.flatMap((id) => { const v = currentOf(w, id); return v?.blocked.length ? [`${id}: ${v.blocked.join(' ')}`] : []; }).join(' ');

/** What a look or its final review leaves behind: all its slides as one design where the picker, the reports and the export look, and how it went. */
async function settle(env: Env, concept: Concept, out: Draft, prior: DraftRecord | null): Promise<{ branch: BranchState; record: DraftRecord; work: DesignWork }> {
  const { s, conceptId } = env;
  const ctx = designCtx(env, out.words);
  const w = atBest(out.work);
  const stopped: DraftStop = out.stopped ?? 'steps';
  const reason = reasonOf(out);
  const known = new Set(s.facts.map((f) => f.id));
  const record: DraftRecord = {
    conceptId, versions: w.versions, draws: w.draws, pictures: w.pictures, used: w.current, submitted: prior?.submitted ?? w.submitted, stopped: prior?.stopped ?? stopped,
    lastReview: w.submitted ? w.lastReview : prior?.lastReview ?? w.lastReview, exchanges: w.exchanges, refusedSubmits: w.refusedSubmits, plain: prior?.plain ?? [],
    wordsChanged: s.storyline ? diffStoryline(s.storyline, out.words.storyline) : [], newFacts: out.words.facts.filter((f) => !known.has(f.id)).map((f) => f.claim),
    polish: prior ? { stopped, submitted: w.submitted } : null,
  };
  const b: BranchState = { conceptId, concept, lost: w.slides.flatMap((id) => currentOf(w, id)?.lost ?? []), reports: [], status: 'failed', roundTrip: [] };
  const missing = w.slides.filter((id) => !currentOf(w, id));
  if (missing.length) return { branch: { ...b, reason: `${missing.length === w.slides.length ? 'no slide was made' : `${missing.join(', ')} was not made`}: ${reason || 'the designer stopped'}` }, record, work: w };
  const { design, report } = await assemble(ctx, w);
  const wrong = stillWrong(w);
  return {
    branch: { ...b, design, reports: [report], status: wrong ? 'needs_fix' : 'ready', ...(reason ? { reason: `${reason}${wrong ? `; still wrong: ${wrong}` : ''}` } : {}) },
    record, work: w,
  };
}

const talkOf = (out: Draft, work: DesignWork, afterPick: DraftTalk['afterPick']): DraftTalk => ({
  designTalk: out.designTalk, contentTalk: out.contentTalk, words: out.words, messages: out.messages, work, afterPick,
});

const SLIDE_EVENTS = new Set<RunEvent['type']>(['step_started', 'step_done', 'agent_step', 'agent_tool_result', 'agent_message', 'draft_updated', 'copy_saved']);
/** Several slides are drawn at once, so everything an agent does for one says which. */
const ofSlide = (emit: (e: RunEvent) => void, slideId: string) => (e: RunEvent) => emit(SLIDE_EVENTS.has(e.type) ? { ...e, slideId } as RunEvent : e);

const emitterOf = (config: LangGraphRunnableConfig) => (e: RunEvent) => { config.writer?.(e); };

/** One look: its cover and its first content slide, from the first drawing to something the user can pick. It never throws for a bad slide. */
export async function draftNode(rt: Runtime, opts: GraphOptions, s: TeamState, conceptId: string, budget: RunBudget, config: LangGraphRunnableConfig): Promise<TeamUpdate> {
  const emit = emitterOf(config);
  const concept = s.concepts.find((c) => c.id === conceptId)!;
  const env: Env = { rt, s, conceptId, stage: 'draft', budget, emit, opts };
  const words: DraftWords = {
    sources: s.sources, facts: s.facts, conflicts: s.conflicts, dropped: s.dropped, storyline: s.storyline!, searched: s.searched ?? 0, found: s.found ?? [], judged: s.judged ?? {}, questions: s.questions ?? 0, pendingQuestion: null,
    askLimit: s.questions ?? 0,
  };
  const t0 = Date.now();
  emit({ type: 'step_started', node: 'draft', branch: conceptId, label: `Drafting ${concept.idea}` });
  return observe(TEAM_DRAFT, 'chain', () => ({ input: directionText(concept), metadata: { concept: conceptId } }), async (o) => {
    const ctx = designCtx(env, words);
    const out = await runDraft(env, {
      designTalk: s.designTalk, contentTalk: s.contentTalk, words, messages: s.messages,
      // The look goes on from the planning conversation: what was read and shown there still is.
      work: newWork({ concepts: s.concepts, conceptId, slides: lookSlides(s), skills: skillsReadIn(s.designTalk, designSkills(ctx)), boards: boardsInView(s.designTalk) }),
      inbox: { role: 'user', text: await draftTask(ctx, concept) }, next: 'designer', steps: 0, ms: 0, stopped: null, failure: '', costs: [],
    }, config);
    const { branch, record, work } = await settle(env, concept, out, null);
    if (branch.design) emit({ type: 'concept_ready', conceptId, idea: concept.idea, thumbnail: thumbnailUrl(s.projectId, conceptId, branch.design), direction: directionLine(concept)! });
    emit({ type: 'step_done', node: 'draft', branch: conceptId, ms: Date.now() - t0 });
    o.update(() => ({ output: { status: branch.status, versions: record.used, submitted: record.submitted, stopped: record.stopped, messages: out.messages.length - s.messages.length }, metadata: { concept: conceptId } }));
    return {
      branches: { [conceptId]: branch }, drafts: { [conceptId]: record }, talks: { [conceptId]: talkOf(out, work, null) }, costs: out.costs,
      ...(branch.design ? {} : { errors: [{ node: 'design_agent', branch: conceptId, message: branch.reason!, retryable: false }] }),
    };
  });
}

/** The slides still to be drawn for the picked look: those never tried, or that failed and may be tried again. */
export function slidesToDraw(s: TeamState, conceptId: string): string[] {
  const story = s.talks[conceptId]!.words.storyline;
  return story.slides.filter((x, i) => i > 1 || coverToRedraw(s, x.id)).map((x) => x.id).filter((id) => {
    const r = s.slides[slideKey(conceptId, id)];
    return !r || (r.current === null && r.tries < TEAM_LIMITS.slideTries && r.stopped !== 'cost');
  });
}

/**
 * One more slide of the picked look (docs/carousel-plan.md 3.2). It starts a conversation of its own with the user's request,
 * the content agent's message, the style sheet, the storyline and the pictures of the first two slides. At most TEAM_LIMITS.slidesAtOnce are drawn at a time. It never
 * throws for a bad slide: one that leaves nothing is recorded as failed, and tried again alone.
 */
export async function slideNode(rt: Runtime, opts: GraphOptions, s: TeamState, conceptId: string, slideId: string, budget: RunBudget, config: LangGraphRunnableConfig, /** What the user wants of a slide of the finished carousel, and that slide as it is. */ change: { text: string; image: ImageRef | null } | null = null): Promise<TeamUpdate> {
  return inTurn(s.runId, TEAM_LIMITS.slidesAtOnce, config.signal, async () => {
    const emit = ofSlide(emitterOf(config), slideId);
    const concept = s.concepts.find((c) => c.id === conceptId)!;
    const { words, work: look } = s.talks[conceptId]!;
    const env: Env = { rt, s, conceptId, stage: 'slide', budget, emit, opts };
    const ctx = designCtx(env, words);
    const key = slideKey(conceptId, slideId);
    const before = s.slides[key];
    const name = slideName(words.storyline, slideId);
    const t0 = Date.now();
    emit({ type: 'step_started', node: 'slide', branch: conceptId, label: `Drawing ${name.toLowerCase()} of ${words.storyline.slides.length}${before ? ' again' : ''}` });
    return observe(TEAM_SLIDE, 'chain', () => ({ input: { concept: conceptId, slide: slideId, plan: concept.style!.slides.find((x) => x.slideId === slideId) }, metadata: { concept: conceptId, slide: slideId } }), async (o) => {
      const [cover, model] = lookSlides(ctx.s);
      const base = versionDir(conceptId, forSlide(ctx, model).slide.index, currentOf(look, model)!.n);
      const from = coverToRedraw(s, slideId);
      const work = newWork({
        concepts: s.concepts, conceptId, stage: 'slide', slides: [slideId], drawLimit: TEAM_LIMITS.slideDraws,
        // The first two slides come along as they are: the footer is copied from the second. A cover that is redrawn starts anew.
        versions: look.versions, current: Object.fromEntries(Object.entries(look.current).filter(([id]) => id !== slideId)),
      });
      const redraw = from ? await redrawTask(rt, s, from, concept) : null;
      const task = await slideTask(ctx, work, concept, {
        slideId, background: backgroundText(lastFrom(s.messages, 'content')?.text ?? null, { input: s.input, sources: words.sources }), storyline: storylineText(words.storyline, words.facts), again: before?.failure ?? '', model: await modelHtml(ctx, look, base), redraw: redraw?.text ?? '', change: change?.text ?? '',
      });
      const images = [
        redraw?.image ?? pictureOf(forSlide(ctx, cover), conceptId, currentOf(look, cover)!.n), pictureOf(forSlide(ctx, model), conceptId, currentOf(look, model)!.n), ...(change?.image ? [change.image] : []),
      ].map((i) => ({ ...i, pin: true as const }));
      const out = await runDraft(env, {
        designTalk: [], contentTalk: [], words, messages: [], work, inbox: { role: 'user', text: task, images }, next: 'designer', steps: 0, ms: 0, stopped: null, failure: '', costs: [],
      }, config);
      // Only what was drawn now: a cover to redraw has the versions of its look already.
      const fresh = out.work.versions.filter((v) => v.slideId === slideId && !look.versions.includes(v) && !look.versions.some((x) => x.slideId === slideId && x.n === v.n));
      const best = bestVersion({ versions: fresh, current: out.work.current }, slideId);
      const failure = best ? '' : reasonOf(out) || 'the designer stopped';
      const record: SlideRecord = {
        conceptId, slideId, versions: fresh, current: best?.n ?? null, draws: (before?.draws ?? 0) + out.work.draws, pictures: [...(before?.pictures ?? []), ...out.work.pictures],
        tries: (before?.tries ?? 0) + 1, failure, stopped: out.stopped ?? 'steps', lastReview: out.work.lastReview, open: out.work.findings,
      };
      emit({ type: 'step_done', node: 'slide', branch: conceptId, label: name, ms: Date.now() - t0 });
      o.update(() => ({ output: { version: record.current, tries: record.tries, stopped: record.stopped, failure, blocked: best?.blocked ?? [] }, ...(best ? {} : { level: 'WARNING' as const, statusMessage: failure }) }));
      return { slides: { [key]: record }, costs: out.costs };
    });
  });
}

/** The model slide as HTML for a colleague: what its designer drew, or its parts when it was edited since. */
async function modelHtml(ctx: DesignCtx, look: DesignWork, dir: string): Promise<string> {
  const v = currentOf(look, lookSlides(ctx.s)[1])!;
  // An edit keeps the page of the drawing it began from; what changed since is in its review.
  let from = v;
  while (from.by === 'edit' && from.from !== null) from = look.versions.find((x) => x.slideId === v.slideId && x.n === from.from)!;
  const html = await ctx.rt.store.readProjectFile(ctx.s.projectId, `${dir.replace(/\d+$/, String(from.n))}/page.html`);
  const parts = v === from ? '' : `\n\nIt was changed after this HTML; the picture shows how it is now. What was changed: ${look.versions.filter((x) => x.slideId === v.slideId && x.n > from.n && x.n <= v.n).map((x) => x.review).join(' ')}`;
  return `\`\`\`html\n${html?.toString('utf8') ?? '(missing)'}\n\`\`\`${parts}`;
}

/**
 * The look with all its slides, before the final review: the ones drawn since are taken over, and a slide that failed
 * every try gets its words set plainly, so none is ever missing. Which ones is told to the user.
 */
export async function gatherSlides(rt: Runtime, s: TeamState, conceptId: string, emit: (e: RunEvent) => void): Promise<TeamUpdate> {
  const talk = s.talks[conceptId]!;
  const draft = s.drafts[conceptId]!;
  const ctx = designCtx({ rt, s, emit }, talk.words);
  const all = talk.words.storyline.slides;
  const records = all.filter((x, i) => i > 1 || coverToRedraw(s, x.id)).map((x) => s.slides[slideKey(conceptId, x.id)]!);
  let work: DesignWork = {
    ...talk.work, slides: all.map((x) => x.id), versions: [...talk.work.versions, ...records.flatMap((r) => r.versions)],
    current: { ...talk.work.current, ...Object.fromEntries(records.flatMap((r) => (r.current === null ? [] : [[r.slideId, r.current]]))) },
    draws: talk.work.draws + records.reduce((a, r) => a + r.draws, 0), pictures: [...talk.work.pictures, ...records.flatMap((r) => r.pictures)],
  };
  const errors: RunError[] = [];
  const failed = records.filter((x) => x.current === null);
  for (const r of failed) {
    if (coverToRedraw(s, r.slideId)) {
      // The look has a cover of its own: better that one than a plain page.
      const error: RunError = { node: 'slide', branch: conceptId, message: `The cover of ${s.coverOf} could not be redrawn for these slides (${r.failure}). The carousel keeps its own cover.`, retryable: false };
      emit({ type: 'error', error });
      errors.push(error);
      continue;
    }
    work = await plainSlide(ctx, work, r.slideId);
    const error: RunError = { node: 'slide', branch: conceptId, message: `${slideName(talk.words.storyline, r.slideId)} could not be designed (${r.failure}). Its words are set plainly in the style of the carousel.`, retryable: false };
    emit({ type: 'error', error });
    errors.push(error);
  }
  return { talks: { [conceptId]: { ...talk, work } }, drafts: { [conceptId]: { ...draft, plain: failed.filter((x) => !coverToRedraw(s, x.slideId)).map((x) => x.slideId) } }, ...(errors.length ? { errors } : {}) };
}

/**
 * The user answered the question the look's content agent noted: the content agent reads the answer and changes the words
 * before the other slides are drawn, so they are drawn once.
 */
export async function newWordsNode(rt: Runtime, opts: GraphOptions, s: TeamState, conceptId: string, budget: RunBudget, config: LangGraphRunnableConfig): Promise<TeamUpdate> {
  const talk = s.talks[conceptId]!;
  const message = talk.afterPick?.message;
  if (!message) return {};
  const env: Env = { rt, s, conceptId, stage: 'polish', budget, emit: emitterOf(config), opts };
  const out = await contentTurnOf(env, {
    contentTalk: talk.contentTalk, words: { ...talk.words, askLimit: talk.words.questions }, messages: talk.messages, work: talk.work, inbox: { role: 'user', text: message },
  }, config);
  return { talks: { [conceptId]: { ...talk, contentTalk: out.contentTalk, words: out.words, messages: out.messages, afterPick: { ...talk.afterPick!, news: out.text } } }, costs: out.costs };
}

/** What each designer of a single slide said last about it: at the change that is on the slide now, and when submitting. */
function slideNotes(s: TeamState, conceptId: string, story: Storyline): string[] {
  return story.slides.flatMap((x) => {
    const r = s.slides[slideKey(conceptId, x.id)];
    if (!r || r.current === null) return [];
    const said = [...new Set([r.versions.find((v) => v.n === r.current)?.review ?? '', r.lastReview].map((t) => t.trim()).filter(Boolean))];
    const open = r.open?.length ? ` Another designer still saw: ${r.open.join(' ')}` : '';
    return said.length || open ? [`- ${x.id}: ${said.join(' ')}${open}`] : [];
  });
}

/**
 * The final review: one designer sees all slides in one picture and repairs the ones that do not fit. It continues the look's
 * own conversations.
 */
export async function polishNode(rt: Runtime, opts: GraphOptions, s: TeamState, conceptId: string, budget: RunBudget, config: LangGraphRunnableConfig): Promise<TeamUpdate> {
  const emit = emitterOf(config);
  const concept = s.concepts.find((c) => c.id === conceptId)!;
  const talk = s.talks[conceptId]!;
  const draft = s.drafts[conceptId]!;
  const after = talk.afterPick;
  const words: DraftWords = { ...talk.words, askLimit: talk.words.questions + (after ? 0 : TEAM_LIMITS.questionsAfterPick) };
  const env: Env = { rt, s, conceptId, stage: 'polish', budget, emit, opts };
  const ctx = designCtx(env, words);
  const t0 = Date.now();
  emit({ type: 'polish_started', branch: conceptId });
  emit({ type: 'step_started', node: 'polish', branch: conceptId, label: `Reviewing all ${words.storyline.slides.length} slides together` });
  const taken: DesignWork = { ...talk.work, stage: 'polish', drawLimit: talk.work.draws + TEAM_LIMITS.polishDraws, submitted: false, gapAsked: talk.work.slides, critiques: 0, critiqued: '', findings: [], earlier: [], outbox: null, sentBack: false };
  const work: DesignWork = { ...taken, versions: await judgedAgain(ctx, taken), seen: versionsKey(taken) };
  const task = polishTask(ctx, work, concept, {
    templates: await templatesForTask(ctx, concept.style!),
    picked: s.mode !== 'batch', plain: draft.plain, notes: slideNotes(s, conceptId, words.storyline), exchangesLeft: TEAM_LIMITS.exchanges - work.exchanges, news: after?.news ?? null,
    unasked: talk.words.pendingQuestion && !after?.message ? talk.words.pendingQuestion.question : null,
  });
  return observe(TEAM_POLISH, 'chain', () => ({ input: task, metadata: { concept: conceptId } }), async (o) => {
    const out = await runDraft(env, {
      designTalk: talk.designTalk, contentTalk: talk.contentTalk, words, messages: talk.messages, work,
      inbox: { role: 'user', text: task, images: [await carouselPicture(ctx, work)] }, next: 'designer', steps: 0, ms: 0, stopped: null, failure: '', costs: [],
    }, config);
    const { branch, record, work: done } = await settle(env, concept, out, draft);
    // A slide that was set plainly and drawn since is a designed one again.
    record.plain = draft.plain.filter((id) => currentOf(done, id)!.n === currentOf(work, id)!.n);
    if (record.plain.length) branch.reason = [branch.reason, `${record.plain.map((id) => slideName(out.words.storyline, id)).join(', ')} could not be designed and holds its words plainly`].filter(Boolean).join('; ');
    emit({ type: 'polish_done', branch: conceptId, version: currentOf(done, done.slides[0]!)?.n ?? null, thumbnail: branch.design ? thumbnailUrl(s.projectId, conceptId, branch.design) : '', status: branch.status });
    emit({ type: 'step_done', node: 'polish', branch: conceptId, ms: Date.now() - t0 });
    o.update(() => ({ output: { status: branch.status, versions: record.used, submitted: out.work.submitted, stopped: record.polish?.stopped, messages: out.messages.length - talk.messages.length }, metadata: { concept: conceptId } }));
    return { branches: { [conceptId]: branch }, drafts: { [conceptId]: record }, talks: { [conceptId]: talkOf(out, done, after) }, costs: out.costs };
  });
}
