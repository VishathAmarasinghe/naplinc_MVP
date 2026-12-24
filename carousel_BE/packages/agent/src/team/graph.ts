import { join } from 'node:path';
import { END, interrupt, isGraphBubbleUp, Send, START, StateGraph, type LangGraphRunnableConfig } from '@langchain/langgraph';
import { SqliteSaver } from '@langchain/langgraph-checkpoint-sqlite';
import { TEAM_LIMITS, type RunEvent } from '@vb/schema';
import { finalizeNode } from '../graph/finalize.ts';
import { budgetFor, emitter, ingestStep, step, type GraphOptions } from '../graph/steps.ts';
import { sourceLabel, type InterruptValue, type ResumeValue } from '../graph/interrupts.ts';
import { RunStoppedError } from '../graph/stop.ts';
import { claimCheckNode } from '../nodes/claimCheck.ts';
import { platformFor } from '../prompts/vars.ts';
import { runtimeWith } from '../look.ts';
import type { Runtime } from '../runtime.ts';
import { briefOf } from './copy.ts';
import { diffStoryline, editStoryline, wholeWords } from './storyline.ts';
import { plainPostText, POST_TEXT_FILE } from '../export/postText.ts';
import { saveSources, userSource } from './content/sources.ts';
import { contentTurn } from './content/turn.ts';
import { saveStorylineFiles } from './content/words.ts';
import { directionsTurn } from './design/turn.ts';
import { draftNode, gatherSlides, newWordsNode, polishNode, slideNode, slidesToDraw } from './draft.ts';
import { afterPickText, ANSWER_LABEL, approvedMessage, changeText, COMMENT_LABEL, commentMessage, handoverText } from './messages.ts';
import { pickNode } from './mix.ts';
import { TeamAnnotation, type TeamState, type TeamUpdate } from './state.ts';

/** The hand-over as the designer receives it, for people to read. */
export const HANDOVER_FILE = 'source/handover.md';

/** What the storyline card shows. `copy`: the same words as one list, for a card that knows nothing of slides. */
export function approveCopyPayload(s: TeamState) {
  return {
    storyline: s.storyline!, copy: wholeWords(s.storyline!), facts: s.facts, conflicts: s.conflicts, dropped: s.dropped, open: s.copyOpen, changes: s.copyChanges,
    message: s.messages.at(-1)?.text ?? null,
    sources: s.sources.map((src) => ({ id: src.id, kind: src.kind, label: sourceLabel(src), publisher: src.publisher ?? null, url: src.url ?? null })),
  };
}

/**
 * The user reads the words: approves them, with or without edits, or asks for a change. Approved words are handed to the
 * designer as one message; a comment goes back to the content agent, and is a source it can quote.
 */
function approveCopyNode(rt: Runtime) {
  return async (s: TeamState): Promise<TeamUpdate> => {
    const v: ResumeValue = s.mode === 'batch'
      ? { kind: 'approve_copy', action: 'approve', version: s.storyline!.version, edits: [] }
      : interrupt<InterruptValue, ResumeValue>({ kind: 'approve_copy', data: approveCopyPayload(s) });
    if (v.kind !== 'approve_copy') throw new Error(`The words card was answered with "${v.kind}"`);
    const storyline = editStoryline(s.storyline!, v.edits);
    const changes = diffStoryline(s.storyline!, storyline);
    const write = (file: string, text: string) => rt.store.writeProjectFile(s.projectId, file, text);
    await saveStorylineFiles({ rt, projectId: s.projectId }, { storyline, facts: s.facts, sources: s.sources });
    if (v.action === 'change') {
      const comment = v.comment.trim();
      const said = userSource(s.sources, COMMENT_LABEL, comment);
      const sources = [...s.sources, said];
      await saveSources({ rt, projectId: s.projectId }, sources);
      return { copyAction: 'change', storyline, sources, contentTalk: [...s.contentTalk, { role: 'user', text: commentMessage(comment, said.id, changes) }] };
    }
    const platform = platformFor(rt, s.input.platform).slug;
    const handover = handoverText(s.messages.at(-1)!, { storyline, facts: s.facts, sources: s.sources, input: s.input, changes });
    const brief = briefOf(wholeWords(storyline), s.input, platform);
    await write('source/brief.json', JSON.stringify(brief, null, 2));
    await write(HANDOVER_FILE, `${handover}\n`);
    return {
      copyAction: 'approve', storyline, copyChanges: changes, brief,
      contentTalk: [...s.contentTalk, { role: 'user', text: approvedMessage(storyline, changes) }],
      designTalk: [{ role: 'user', text: handover }],
    };
  };
}

/** The user answers the question the picked draft's content agent noted; new-words lets its content agent read the answer. */
function askAfterPickNode(rt: Runtime) {
  return async (s: TeamState): Promise<TeamUpdate> => {
    const id = s.chosenConceptId!;
    const talk = s.talks[id]!;
    const q = talk.words.pendingQuestion!;
    // First, before anything else: the node runs again from the top when it is answered.
    const v = interrupt<InterruptValue, ResumeValue>({ kind: 'question', data: { question: q.question, reason: q.reason } });
    const answer = v.kind === 'question' ? v.answer?.trim() : '';
    const words = { ...talk.words, questions: talk.words.questions + 1 };
    if (!answer) return { talks: { [id]: { ...talk, words, afterPick: { question: q.question, message: null } } } };
    const added = userSource(words.sources, ANSWER_LABEL, answer);
    const sources = [...words.sources, added];
    await saveSources({ rt, projectId: s.projectId, branch: id }, sources);
    return { talks: { [id]: { ...talk, words: { ...words, sources }, afterPick: { question: q.question, message: afterPickText(id, q.question, added) } } } };
  };
}

/**
 * The picked draft's words become the run's: the claim check, the export and later edits read them from source/. The
 * words the user approved stay in the hand-over.
 */
function adoptWordsNode(rt: Runtime) {
  return async (s: TeamState): Promise<TeamUpdate> => {
    const id = s.chosenConceptId;
    const w = id ? s.talks[id]?.words : undefined;
    if (!w) return {};
    const brief = briefOf(wholeWords(w.storyline), s.input, platformFor(rt, s.input.platform).slug);
    const write = (file: string, data: unknown) => rt.store.writeProjectFile(s.projectId, file, JSON.stringify(data, null, 2));
    await Promise.all([
      saveStorylineFiles({ rt, projectId: s.projectId }, w), rt.store.writeProjectFile(s.projectId, POST_TEXT_FILE, `${w.storyline.postText || plainPostText(w.storyline)}\n`), write('source/brief.json', brief), write('source/facts.json', { facts: w.facts, dropped: w.dropped, conflicts: w.conflicts }),
      saveSources({ rt, projectId: s.projectId }, w.sources),
    ]);
    return {
      storyline: w.storyline, searched: w.searched, found: w.found, facts: w.facts, sources: w.sources, conflicts: w.conflicts, dropped: w.dropped, judged: w.judged, questions: w.questions, brief,
      copyChanges: s.storyline ? diffStoryline(s.storyline, w.storyline) : [],
    };
  };
}

/** What changed on the way from the approved words to the saved carousel (plan A7, A8); null without a saved draft. */
export function finalChanges(s: TeamState): Extract<RunEvent, { type: 'copy_changes' }> | null {
  const id = s.chosenConceptId;
  const d = id ? s.drafts[id] : undefined;
  if (!id || !d) return null;
  return { type: 'copy_changes', branch: id, changes: s.copyChanges, newFacts: d.newFacts, labels: [...new Set(d.versions.filter((v) => d.used[v.slideId] === v.n).flatMap((v) => v.added))] };
}

/** What the user is told after the save: the words that changed during design, new facts, and the designer's own labels (plan A7, A8). */
export function finalNote(s: TeamState): string | null {
  const c = finalChanges(s);
  if (!c) return null;
  const parts = [
    ...(c.changes.length ? [`Words changed during design (your approved words are in the hand-over):\n${changeText(c.changes)}`] : []),
    ...(c.newFacts.length ? [`New facts from your sources, marked new:\n${c.newFacts.map((f) => `- new: ${f}`).join('\n')}`] : []),
    ...(c.labels.length ? [`Labels the designer added: ${c.labels.map((a) => `"${a}"`).join(', ')}.`] : []),
  ];
  return parts.length ? parts.join('\n\n') : null;
}

const draftsToMake = (s: TeamState) => s.concepts.filter((c) => !s.branches[c.id]).map((c) => c.id);
type Sent = TeamState & { sendConceptId: string; sendSlideId?: string };
/** The slides of the picked look that are still to be drawn, at the same time; none left: on to the final review. */
const nextSlides = (s: TeamState) => {
  const id = s.chosenConceptId!;
  const left = slidesToDraw(s, id);
  return left.length ? left.map((slide) => new Send('slide', { ...s, sendConceptId: id, sendSlideId: slide })) : 'gather_slides';
};

/**
 * The run of a carousel: its storyline and the user's approval; three looks, each drawn as two slides at once; the pick; the
 * other slides of the picked look, up to three at a time, a failed one again alone; the final review of all slides
 * together; then saving and the claim check. In batch mode the first look that can be used is the picked one. Every step is
 * saved, so a stopped run goes on where it was.
 */
export function buildTeamGraph(rt: Runtime, opts: GraphOptions = {}) {
  /** The runtime with this carousel's own name, handle and logo. */
  const own = (s: TeamState) => runtimeWith(rt, s.input.look);
  const content = async (s: TeamState, config: LangGraphRunnableConfig): Promise<TeamUpdate> =>
    contentTurn({
      rt: own(s), projectId: s.projectId, runId: s.runId, input: s.input, mode: s.mode, scenarioAnswer: s.scenarioAnswer, emit: emitter(config), fetch: opts.fetch,
      stage: 'words', askLimit: TEAM_LIMITS.questionsBeforeDrafts,
    }, s, budgetFor(s), config);
  const directions = async (s: TeamState, config: LangGraphRunnableConfig): Promise<TeamUpdate> => {
    const emit = emitter(config);
    const t0 = Date.now();
    emit({ type: 'step_started', node: 'directions', label: s.concepts.length ? 'Planning three more looks' : 'Planning three looks' });
    try {
      return await directionsTurn({ rt: own(s), s, emit }, budgetFor(s), config);
    } catch (err) {
      // "Three more" failing must not cost the user the drafts already made: back to the picker with an error.
      if (isGraphBubbleUp(err) || err instanceof RunStoppedError || config.signal?.aborted || !s.concepts.length) throw err;
      const error = { node: 'directions', message: `Could not plan more looks: ${err instanceof Error ? err.message : String(err)}`, retryable: true };
      emit({ type: 'error', error });
      return { errors: [error] };
    } finally {
      emit({ type: 'step_done', node: 'directions', ms: Date.now() - t0 });
    }
  };
  const graph = new StateGraph(TeamAnnotation)
    .addNode('ingest', ingestStep(rt, opts))
    .addNode('content', content)
    .addNode('approve_copy', approveCopyNode(rt))
    .addNode('directions', directions)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .addNode('draft', ((s: Sent, config: LangGraphRunnableConfig) => draftNode(own(s), opts, s, s.sendConceptId, budgetFor(s), config)) as any)
    .addNode('pick_concept', pickNode)
    .addNode('ask_after_pick', askAfterPickNode(rt))
    .addNode('slide', ((s: Sent, config: LangGraphRunnableConfig) => slideNode(own(s), opts, s, s.sendConceptId, s.sendSlideId!, budgetFor(s), config)) as any)
    .addNode('new_words', (s: TeamState, config: LangGraphRunnableConfig) => newWordsNode(own(s), opts, s, s.chosenConceptId!, budgetFor(s), config))
    // The slides of a round meet here: an edge of a slide itself would not know of the others.
    .addNode('slides_done', () => ({}))
    .addNode('gather_slides', (s: TeamState, config: LangGraphRunnableConfig) => gatherSlides(own(s), s, s.chosenConceptId!, emitter(config)))
    .addNode('polish', (s: TeamState, config: LangGraphRunnableConfig) => polishNode(own(s), opts, s, s.chosenConceptId!, budgetFor(s), config))
    .addNode('adopt_words', adoptWordsNode(rt))
    .addNode('finalize', step('finalize', 'Saving the design', async (s, _budget, config) => {
      const out = await finalizeNode(rt, s, emitter(config));
      const note = finalNote(s as TeamState);
      const changes = finalChanges(s as TeamState);
      if (!out.errors?.length) {
        // The app shows the changes as a card; batch runs (scenarios, reports) read them as text.
        if (s.mode === 'batch' && note) emitter(config)({ type: 'message_delta', text: `\n\n${note}` });
        if (changes) emitter(config)(changes);
      }
      return out;
    }))
    .addNode('claim_check', step('claim_check', 'Checking the words', (s, budget, config) => claimCheckNode(rt, s, { budget, sink: { emit: emitter(config) } })))
    .addEdge(START, 'ingest')
    .addConditionalEdges('ingest', (s) => (s.halt ? END : 'content'), ['content', END])
    .addEdge('content', 'approve_copy')
    .addConditionalEdges('approve_copy', (s) => (s.copyAction === 'change' ? 'content' : rt.storylineOnly ? END : 'directions'), ['content', 'directions', END])
    .addConditionalEdges('directions', (s) => {
      const ids = draftsToMake(s);
      return ids.length ? ids.map((id) => new Send('draft', { ...s, sendConceptId: id })) : 'pick_concept';
    }, ['draft', 'pick_concept'])
    .addEdge('draft', 'pick_concept')
    .addConditionalEdges('pick_concept', (s) => {
      if (s.pickAction === 'more') return 'directions';
      if (s.mode !== 'batch' && s.chosenConceptId && s.talks[s.chosenConceptId]?.words.pendingQuestion) return 'ask_after_pick';
      // No look could be used: saving says so.
      return s.chosenConceptId ? nextSlides(s) : 'adopt_words';
    }, ['directions', 'ask_after_pick', 'slide', 'gather_slides', 'adopt_words'])
    .addEdge('ask_after_pick', 'new_words')
    .addConditionalEdges('new_words', nextSlides, ['slide', 'gather_slides'])
    .addEdge('slide', 'slides_done')
    .addConditionalEdges('slides_done', nextSlides, ['slide', 'gather_slides'])
    .addEdge('gather_slides', 'polish')
    .addEdge('polish', 'adopt_words')
    .addEdge('adopt_words', 'finalize')
    .addEdge('finalize', 'claim_check')
    .addEdge('claim_check', END);
  return graph.compile({ checkpointer: SqliteSaver.fromConnString(join(rt.workspace, 'checkpoints.sqlite')) });
}

export type TeamGraph = ReturnType<typeof buildTeamGraph>;
const cache = new WeakMap<Runtime, TeamGraph>();
export function teamGraph(rt: Runtime): TeamGraph {
  let g = cache.get(rt);
  if (!g) { g = buildTeamGraph(rt); cache.set(rt, g); }
  return g;
}
