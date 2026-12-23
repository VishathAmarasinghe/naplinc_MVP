import { Annotation, END, isGraphBubbleUp, START, StateGraph, type LangGraphRunnableConfig } from '@langchain/langgraph';
import { TEAM_LIMITS, type Concept, type CostEntry, type RunEvent, type TeamMessage } from '@vb/schema';
import { directionLine, thumbnailUrl } from '../graph/interrupts.ts';
import { RunStoppedError } from '../graph/stop.ts';
import type { GraphOptions } from '../graph/steps.ts';
import type { BranchState } from '../graph/types.ts';
import type { RunBudget } from '../models/budget.ts';
import { platformFor } from '../prompts/vars.ts';
import type { Runtime } from '../runtime.ts';
import { observe } from '../trace/langfuse.ts';
import { TEAM_DRAFT, TEAM_POLISH } from '../trace/names.ts';
import { briefOf } from './copy.ts';
import { designSlide, diffStoryline } from './storyline.ts';
import type { ContentCtx } from './content/state.ts';
import { contentReply, type ContentReply } from './content/turn.ts';
import { loadDesign, loadReport, pageForContent, versionDir } from './design/page.ts';
import { DESIGN_AGENT, newWork, versionOf, type DesignCtx, type DesignWork, type DraftRecord, type DraftStop } from './design/state.ts';
import { bestVersion, designSystem, designTools, directionText, draftTask, polishTask, STOPPED } from './design/turn.ts';
import { designSkills, skillsReadIn } from './design/tools/skills.ts';
import { boardsInView, type TalkMessage } from './history.ts';
import { agentTurn } from './loop.ts';
import { designerMessageText, lastFrom, nextMessageId, noReplyText, replyText } from './messages.ts';
import type { DraftTalk, DraftWords, TeamState, TeamUpdate } from './state.ts';

/**
 * One draft (visual-builder/docs/two-agent-plan.md A3, B3): the designer works until it submits, runs out, or writes to the content agent;
 * then the content agent answers and the designer goes on. The same graph polishes the picked draft. Each draft works on
 * its own copy of both conversations and of the words, so three drafts at once cannot disturb each other.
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
  /** Put before the content agent's first answer, when a polish starts with the content agent. */
  preface: last<string | null>(),
  costs: Annotation<CostEntry[]>({ reducer: (a, b) => a.concat(b), default: () => [] }),
});
type Draft = typeof DraftAnnotation.State;

const LIMITS: Record<Stage, { steps: number; ms: number }> = {
  draft: { steps: TEAM_LIMITS.draftSteps, ms: TEAM_LIMITS.draftMs },
  polish: { steps: TEAM_LIMITS.polishSteps, ms: TEAM_LIMITS.polishMs },
};
const NO_TOOL = 'That reached nobody: you work through your tools. Use one now.';

type Env = { rt: Runtime; s: TeamState; conceptId: string; stage: Stage; budget: RunBudget; emit(e: RunEvent): void; opts: GraphOptions };

/** The run as the designer's tools see it in this draft: with the draft's own words, and a brief made from them. */
function viewOf(env: Env, words: DraftWords): TeamState {
  const { s, rt } = env;
  const copy = designSlide(words.storyline);
  const brief = words.storyline.version === s.storyline?.version && s.brief ? s.brief : briefOf(copy, s.input, platformFor(rt, s.input.platform).slug);
  return { ...s, storyline: words.storyline, copy, facts: words.facts, sources: words.sources, conflicts: words.conflicts, dropped: words.dropped, brief };
}
const designCtx = (env: Env, words: DraftWords): DesignCtx => ({ rt: env.rt, s: viewOf(env, words), emit: env.emit });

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
        maxSteps: left, lastSteps: 'Solve what is blocked, then submit your best version.', noTool: NO_TOOL,
        time: { ms: Math.max(0, limits.ms - d.ms), steps: TEAM_LIMITS.lateSteps, text: 'Your time is up: finish now.' },
        sent: (w) => w.outbox?.text ?? (w.versions.length ? { submitted: w.submitted, version: w.current, blocked: versionOf(w, w.current)?.blocked } : null),
        userCanEnd: env.stage === 'polish',
      }, { talk: [...d.designTalk, ...(d.inbox ? [d.inbox] : [])], work: { ...d.work, outbox: null } }, config);
      const done = { designTalk: out.talk, work: out.work, steps: d.steps + out.steps, ms: d.ms + Date.now() - t0, costs: out.costs, inbox: null };
      const outbox = out.stopped === 'done' && !out.work.submitted ? out.work.outbox : null;
      if (!outbox) return { ...done, stopped: out.stopped, next: 'done' };
      const message: TeamMessage = { id: nextMessageId(d.messages), from: 'design', to: 'content', replyTo: lastFrom(d.messages, 'content')?.id ?? null, text: outbox.text };
      emit({ type: 'agent_message', message, branch: conceptId });
      const page = await pageForContent(ctx, out.work, outbox.parts);
      const text = designerMessageText(message, {
        storyline: d.words.storyline, facts: d.words.facts, sources: d.words.sources, input: s.input, concept: ctx.s.concepts.find((c) => c.id === conceptId)!,
        version: page.version, notOnPage: page.notOnPage, space: page.space, parts: page.parts, exchange: out.work.exchanges, stage: env.stage,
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
    const ctx: ContentCtx = {
      rt, projectId: s.projectId, runId: s.runId, input: s.input, mode: s.mode, scenarioAnswer: s.scenarioAnswer, emit, fetch: env.opts.fetch,
      stage: env.stage, askLimit: d.words.askLimit, branch: conceptId,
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
    const out: Partial<Draft> = { contentTalk: r.talk, words, messages: [...d.messages, reply], inbox: { role: 'user', text: d.preface ? `${d.preface}\n\n---\n\n${text}` : text }, preface: null, costs: r.costs };
    // A content agent stopped by the cost cap leaves nothing the designer could still pay for.
    return r.stopped === 'cost' ? { ...out, next: 'done', stopped: 'cost' } : { ...out, next: 'designer' };
  };

  return new StateGraph(DraftAnnotation)
    .addNode('designer', designer)
    .addNode('content', content)
    .addConditionalEdges(START, (d) => (d.next === 'content' ? 'content' : 'designer'), ['designer', 'content'])
    .addConditionalEdges('designer', (d) => (d.next === 'content' ? 'content' : END), ['content', END])
    .addConditionalEdges('content', (d) => (d.next === 'designer' ? 'designer' : END), ['designer', END])
    // No checkpointer option: it uses the run's, so a draft continues where it stopped.
    .compile();
}

/** Each designer turn and each answer is a graph step; a few more for the edges. */
const RECURSION = 4 * (TEAM_LIMITS.exchanges + 1) + 4;

const runDraft = (env: Env, start: Draft, config: LangGraphRunnableConfig): Promise<Draft> =>
  draftGraph(env).invoke(start, { ...config, recursionLimit: RECURSION }) as Promise<Draft>;

/** The design the draft ends with, copied where the picker, the reports and the score sheet look; and how it went. */
async function settle(env: Env, concept: Concept, out: Draft, prior: DraftRecord | null): Promise<{ branch: BranchState; record: DraftRecord; version: number | null }> {
  const { rt, s, conceptId } = env;
  const ctx = designCtx(env, out.words);
  const w = out.work;
  const v = bestVersion(w);
  const stopped: DraftStop = out.stopped ?? 'steps';
  const reason = w.submitted ? '' : [STOPPED[stopped as keyof typeof STOPPED], out.failure].filter(Boolean).join(': ');
  const known = new Set(s.facts.map((f) => f.id));
  const common = {
    exchanges: w.exchanges, refusedSubmits: w.refusedSubmits, wordsChanged: s.storyline ? diffStoryline(s.storyline, out.words.storyline) : [],
    newFacts: out.words.facts.filter((f) => !known.has(f.id)).map((f) => f.claim),
  };
  const record: DraftRecord = prior
    ? { ...prior, ...common, versions: w.versions, draws: w.draws, pictures: w.pictures, used: v?.n ?? prior.used, lastReview: w.submitted ? w.lastReview : prior.lastReview, polish: { stopped, submitted: w.submitted, from: w.versions.find((x) => x.n > (prior.versions.at(-1)?.n ?? 0))?.n ?? null } }
    : { conceptId, versions: w.versions, draws: w.draws, pictures: w.pictures, used: v?.n ?? null, submitted: w.submitted, lastReview: w.lastReview, stopped, ...common, polish: null };
  const b: BranchState = { conceptId, concept, lost: v?.lost ?? [], reports: [], status: 'failed', roundTrip: [] };
  if (!v) return { branch: { ...b, reason: `no page was made: ${reason}` }, record, version: null };
  const design = await loadDesign(ctx, conceptId, v.n);
  const copy = (from: string, to: string) => rt.store.readProjectFile(s.projectId, `${versionDir(conceptId, v.n)}/${from}`).then((buf) => buf && rt.store.writeProjectFile(s.projectId, `concepts/${conceptId}/${to}`, buf));
  await Promise.all([copy('design.json', 'design.json'), copy('page.png', 'render.png'), copy('checks.json', 'checks.json'), copy('page.html', 'design.html')]);
  const status = v.blocked.length ? 'needs_fix' : 'ready';
  return {
    branch: { ...b, design, reports: [await loadReport(ctx, conceptId, v.n)], status, ...(reason ? { reason: `${reason}${v.blocked.length ? `; still wrong: ${v.blocked.join(' ')}` : ''}` } : {}) },
    record, version: v.n,
  };
}

const talkOf = (out: Draft, afterPick: DraftTalk['afterPick']): DraftTalk => ({
  designTalk: out.designTalk, contentTalk: out.contentTalk, words: out.words, messages: out.messages, work: out.work, afterPick,
});

/** One direction from its first drawing to a page the user can pick, in today's branch shape. It never throws for a bad page. */
export async function draftNode(rt: Runtime, opts: GraphOptions, s: TeamState, conceptId: string, budget: RunBudget, config: LangGraphRunnableConfig): Promise<TeamUpdate> {
  const emit = (e: RunEvent) => { config.writer?.(e); };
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
      // The draft goes on from the planning conversation: what was read and shown there still is.
      work: newWork({ concepts: s.concepts, conceptId, skills: skillsReadIn(s.designTalk, designSkills(ctx)), boards: boardsInView(s.designTalk) }),
      inbox: { role: 'user', text: await draftTask(ctx, concept) }, next: 'designer', steps: 0, ms: 0, stopped: null, failure: '', preface: null, costs: [],
    }, config);
    const { branch, record } = await settle(env, concept, out, null);
    if (branch.design) emit({ type: 'concept_ready', conceptId, idea: concept.idea, thumbnail: thumbnailUrl(s.projectId, conceptId, branch.design), direction: directionLine(concept)! });
    emit({ type: 'step_done', node: 'draft', branch: conceptId, ms: Date.now() - t0 });
    o.update(() => ({ output: { status: branch.status, version: record.used, submitted: record.submitted, stopped: record.stopped, messages: out.messages.length - s.messages.length }, metadata: { concept: conceptId } }));
    return {
      branches: { [conceptId]: branch }, drafts: { [conceptId]: record }, talks: { [conceptId]: talkOf(out, null) }, costs: out.costs,
      ...(branch.design ? {} : { errors: [{ node: 'design_agent', branch: conceptId, message: branch.reason!, retryable: false }] }),
    };
  });
}

/**
 * The picked draft, finished: a craft pass, then the biggest weakness (plan A11). It continues the draft's own
 * conversations; when the user answered the question its content agent noted, the content agent speaks first.
 */
export async function polishNode(rt: Runtime, opts: GraphOptions, s: TeamState, conceptId: string, budget: RunBudget, config: LangGraphRunnableConfig): Promise<TeamUpdate> {
  const emit = (e: RunEvent) => { config.writer?.(e); };
  const concept = s.concepts.find((c) => c.id === conceptId)!;
  const talk = s.talks[conceptId]!;
  const draft = s.drafts[conceptId]!;
  const after = talk.afterPick;
  const words: DraftWords = { ...talk.words, askLimit: talk.words.questions + (after ? 0 : TEAM_LIMITS.questionsAfterPick) };
  const env: Env = { rt, s, conceptId, stage: 'polish', budget, emit, opts };
  const work: DesignWork = { ...talk.work, stage: 'polish', drawLimit: talk.work.draws + TEAM_LIMITS.polishDraws, submitted: false, gapAsked: false, outbox: null, sentBack: false };
  const task = polishTask(concept, {
    picked: s.mode !== 'batch', draft, current: versionOf(work, work.current), exchangesLeft: TEAM_LIMITS.exchanges - work.exchanges,
    unasked: talk.words.pendingQuestion && !after?.message ? talk.words.pendingQuestion.question : null,
  });
  const t0 = Date.now();
  emit({ type: 'polish_started', branch: conceptId });
  emit({ type: 'step_started', node: 'polish', branch: conceptId, label: `Polishing ${concept.idea}` });
  return observe(TEAM_POLISH, 'chain', () => ({ input: task, metadata: { concept: conceptId } }), async (o) => {
    const first: Inbox = { role: 'user', text: after?.message ?? task };
    const out = await runDraft(env, {
      designTalk: talk.designTalk, contentTalk: talk.contentTalk, words, messages: talk.messages, work,
      inbox: first, next: after?.message ? 'content' : 'designer', steps: 0, ms: 0, stopped: null, failure: '', preface: after?.message ? task : null, costs: [],
    }, config);
    const { branch, record, version } = await settle(env, concept, out, draft);
    // The draft's page stays when the polish left nothing better.
    const kept = branch.design ? branch : s.branches[conceptId]!;
    emit({ type: 'polish_done', branch: conceptId, version, thumbnail: kept.design ? thumbnailUrl(s.projectId, conceptId, kept.design) : '', status: kept.status });
    emit({ type: 'step_done', node: 'polish', branch: conceptId, ms: Date.now() - t0 });
    o.update(() => ({ output: { status: kept.status, version, submitted: out.work.submitted, stopped: record.polish?.stopped, messages: out.messages.length - talk.messages.length }, metadata: { concept: conceptId } }));
    return { branches: { [conceptId]: kept }, drafts: { [conceptId]: record }, talks: { [conceptId]: talkOf(out, after) }, costs: out.costs };
  });
}
