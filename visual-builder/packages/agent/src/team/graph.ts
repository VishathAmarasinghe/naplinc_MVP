import { join } from 'node:path';
import { END, interrupt, START, StateGraph, type LangGraphRunnableConfig } from '@langchain/langgraph';
import { SqliteSaver } from '@langchain/langgraph-checkpoint-sqlite';
import type { RunEvent } from '@vb/schema';
import { budgetFor, ingestStep, type GenerationGraph, type GraphOptions } from '../graph/graph.ts';
import { sourceLabel, type InterruptValue, type ResumeValue } from '../graph/interrupts.ts';
import { platformFor } from '../prompts/vars.ts';
import type { Runtime } from '../runtime.ts';
import { applyEdits, briefOf, diffCopy } from './copy.ts';
import { saveSources, userSource } from './content/sources.ts';
import { contentTurn } from './content/turn.ts';
import { COPY_FILE } from './content/words.ts';
import { directionsTurn, draftTurn } from './design/turn.ts';
import { approvedMessage, COMMENT_LABEL, commentMessage, handoverText } from './messages.ts';
import { TeamAnnotation, type TeamState, type TeamUpdate } from './state.ts';

/** The hand-over as the designer receives it, for people to read. */
export const HANDOVER_FILE = 'source/handover.md';

/** What the words card shows. */
export function approveCopyPayload(s: TeamState) {
  return {
    copy: s.copy!, facts: s.facts, conflicts: s.conflicts, dropped: s.dropped, open: s.copyOpen, changes: s.copyChanges,
    message: s.messages.at(-1)?.text ?? null,
    sources: s.sources.map((src) => ({ id: src.id, label: sourceLabel(src), publisher: src.publisher ?? null, url: src.url ?? null })),
  };
}

/**
 * The user reads the words: approves them, with or without edits, or asks for a change. Approved words are handed to the
 * designer as one message; a comment goes back to the content agent, and is a source it can quote.
 */
function approveCopyNode(rt: Runtime) {
  return async (s: TeamState): Promise<TeamUpdate> => {
    const v: ResumeValue = s.mode === 'batch'
      ? { kind: 'approve_copy', action: 'approve', version: s.copy!.version, edits: [] }
      : interrupt<InterruptValue, ResumeValue>({ kind: 'approve_copy', data: approveCopyPayload(s) });
    if (v.kind !== 'approve_copy') throw new Error(`The words card was answered with "${v.kind}"`);
    const copy = applyEdits(s.copy!, v.edits);
    const changes = diffCopy(s.copy!, copy);
    const write = (file: string, text: string) => rt.store.writeProjectFile(s.projectId, file, text);
    await write(COPY_FILE, JSON.stringify(copy, null, 2));
    if (v.action === 'change') {
      const comment = v.comment.trim();
      const said = userSource(s.sources, COMMENT_LABEL, comment);
      const sources = [...s.sources, said];
      await saveSources({ rt, projectId: s.projectId }, sources);
      return { copyAction: 'change', copy, sources, contentTalk: [...s.contentTalk, { role: 'user', text: commentMessage(comment, said.id, changes) }] };
    }
    const brief = briefOf(copy, s.input, platformFor(rt, s.input.platform).slug);
    const handover = handoverText(s.messages.at(-1)!, { copy, facts: s.facts, sources: s.sources, input: s.input, changes });
    await write('source/brief.json', JSON.stringify(brief, null, 2));
    await write(HANDOVER_FILE, `${handover}\n`);
    return {
      copyAction: 'approve', copy, copyChanges: changes, brief,
      contentTalk: [...s.contentTalk, { role: 'user', text: approvedMessage(copy, changes) }],
      designTalk: [{ role: 'user', text: handover }],
    };
  };
}

/**
 * The two-agent run. After the words are approved the design agent plans three directions and makes the strongest one
 * (phase 2); the other two, the conversation and the pick come in phase 3.
 */
export function buildTeamGraph(rt: Runtime, opts: GraphOptions = {}) {
  const content = async (s: TeamState, config: LangGraphRunnableConfig): Promise<TeamUpdate> => {
    const emit = (e: RunEvent) => { config.writer?.(e); };
    return contentTurn({ rt, projectId: s.projectId, runId: s.runId, input: s.input, mode: s.mode, scenarioAnswer: s.scenarioAnswer, emit, fetch: opts.fetch }, s, budgetFor(s), config);
  };
  const designer = (s: TeamState, config: LangGraphRunnableConfig) => ({ rt, s, emit: (e: RunEvent) => { config.writer?.(e); } });
  const graph = new StateGraph(TeamAnnotation)
    .addNode('ingest', ingestStep(rt, opts))
    .addNode('content', content)
    .addNode('approve_copy', approveCopyNode(rt))
    .addNode('directions', (s: TeamState, config: LangGraphRunnableConfig) => directionsTurn(designer(s, config), budgetFor(s), config))
    .addNode('draft', (s: TeamState, config: LangGraphRunnableConfig) => draftTurn(designer(s, config), s.concepts[0]!.id, budgetFor(s), config))
    .addEdge(START, 'ingest')
    .addConditionalEdges('ingest', (s) => (s.halt ? END : 'content'), ['content', END])
    .addEdge('content', 'approve_copy')
    .addConditionalEdges('approve_copy', (s) => (s.copyAction === 'change' ? 'content' : 'directions'), ['content', 'directions'])
    .addEdge('directions', 'draft')
    .addEdge('draft', END);
  // The run code only streams, reads and resumes a graph, which is the same for both.
  return graph.compile({ checkpointer: SqliteSaver.fromConnString(join(rt.workspace, 'checkpoints.sqlite')) }) as unknown as GenerationGraph;
}

const cache = new WeakMap<Runtime, GenerationGraph>();
export function teamGraph(rt: Runtime): GenerationGraph {
  let g = cache.get(rt);
  if (!g) { g = buildTeamGraph(rt); cache.set(rt, g); }
  return g;
}
