import { join } from 'node:path';
import { END, Send, START, StateGraph, type LangGraphRunnableConfig } from '@langchain/langgraph';
import { SqliteSaver } from '@langchain/langgraph-checkpoint-sqlite';
import { COST_CAP_USD, type RunEvent } from '@vb/schema';
import { RunBudget } from '../models/budget.ts';
import { briefNode } from '../nodes/brief.ts';
import { buildCarouselNode } from '../nodes/buildCarousel.ts';
import { claimCheckNode } from '../nodes/claimCheck.ts';
import { conceptsNode } from '../nodes/concepts.ts';
import { factsNode } from '../nodes/facts.ts';
import { ingest } from '../nodes/ingest.ts';
import { pickLibraryNode } from '../nodes/pickLibraryNode.ts';
import type { Runtime } from '../runtime.ts';
import { observe, readable } from '../trace/langfuse.ts';
import { stepName } from '../trace/names.ts';
import { readTrace } from '../trace/trace.ts';
import { FetchError, type FetchOptions } from '../sources/fetchSource.ts';
import { branchSummary, runBranch } from './branch.ts';
import { finalizeNode } from './finalize.ts';
import { approveBriefNode, askQuestionNode, pickConceptNode } from './interrupts.ts';
import { GraphAnnotation, type GraphUpdate } from './state.ts';
import type { GraphState } from './types.ts';

export type GraphOptions = { fetch?: FetchOptions };

const budgets = new Map<string, RunBudget>();
/** The run's budget, rebuilt from the saved costs after a restart. */
export function budgetFor(s: Pick<GraphState, 'runId' | 'input' | 'costs'>): RunBudget {
  let b = budgets.get(s.runId);
  if (!b) {
    b = new RunBudget(COST_CAP_USD[s.input.format]);
    for (const c of s.costs ?? []) b.add(c);
    budgets.set(s.runId, b);
  }
  return b;
}
export const forgetBudget = (runId: string) => budgets.delete(runId);
/**
 * For a run that continues in a new process: its budget from trace.jsonl, which has every paid call. The state misses what
 * an agent paid before it paused, because its step is only saved when the turn ends.
 */
export async function restoreBudget(rt: Runtime, s: Pick<GraphState, 'runId' | 'projectId' | 'input'>): Promise<void> {
  if (budgets.has(s.runId)) return;
  const b = new RunBudget(COST_CAP_USD[s.input.format]);
  for (const t of await readTrace(rt.store, s.projectId, s.runId)) {
    if (t.usd) b.add({ node: t.node, ...(t.branch ? { branch: t.branch } : {}), model: t.model, inputTokens: t.inputTokens, outputTokens: t.outputTokens, usd: t.usd, ms: t.ms });
  }
  budgets.set(s.runId, b);
}

const emitter = (config: LangGraphRunnableConfig) => (e: RunEvent) => { config.writer?.(e); };

/** What a step works from, for its trace: the parts of the state that decide its result, not the whole state. */
function stepInput(node: string, s: GraphState): unknown {
  if (node === 'ingest') return s.input;
  if (node === 'brief') return { sources: s.sources, answer: s.answer };
  if (node === 'facts') return { brief: s.brief, sources: s.sources };
  if (node === 'pick_library') return { format: s.input.format, topicTags: s.brief?.topicTags };
  if (node === 'concepts') return { brief: s.brief, facts: s.facts?.map((f) => f.claim), excludeIdeas: s.excludeIdeas };
  return { chosenConcept: s.concepts?.find((c) => c.id === s.chosenConceptId) ?? s.chosenConceptId };
}

/**
 * Wraps a node with step_started / step_done events (time and cost). The node works on its own scope of the run's budget,
 * and that scope is what the state's `costs` get: it also holds paid calls whose answer the node could not use.
 */
export function step(node: string, label: string, fn: (s: GraphState, budget: RunBudget, config: LangGraphRunnableConfig) => Promise<GraphUpdate>) {
  return async (s: GraphState, config: LangGraphRunnableConfig): Promise<GraphUpdate> => {
    const emit = emitter(config);
    emit({ type: 'step_started', node, label });
    const t0 = Date.now();
    const budget = budgetFor(s).scope();
    const [name, type] = stepName(node);
    const out = await observe(name, type, () => ({ input: stepInput(node, s) }), async (o) => {
      const update = await fn(s, budget, config);
      o.update(() => { const { costs: _costs, branches, ...rest } = update as Partial<GraphState>; return { output: readable({ ...rest, ...(branches ? { concepts: Object.values(branches).map(branchSummary) } : {}) }) }; });
      return update;
    });
    emit({ type: 'step_done', node, label, ms: Date.now() - t0, usd: budget.spentUsd });
    return { ...out, costs: budget.entries };
  };
}

/** Reads the user's input into sources; a link that cannot be read ends the run with needs_text. */
export const ingestStep = (rt: Runtime, opts: GraphOptions) => step('ingest', 'Reading the source', async (s) => {
  try {
    return { sources: await ingest(rt, s.input, { projectId: s.projectId, runId: s.runId }, opts.fetch) };
  } catch (err) {
    if (!(err instanceof FetchError)) throw err;
    return { halt: 'needs_text', errors: [{ node: 'ingest', message: `could not read the page (${err.reason})`, retryable: false }] };
  }
});

/** Node ids differ from state keys (LangGraph forbids a node named like a channel): brief → write_brief and so on. */
export function buildGenerationGraph(rt: Runtime, opts: GraphOptions = {}) {
  const newConcepts = (s: GraphState) => s.concepts.filter((c) => !s.branches[c.id]).map((c) => c.id);

  const graph = new StateGraph(GraphAnnotation)
    .addNode('ingest', ingestStep(rt, opts))
    .addNode('write_brief', step('brief', 'Writing the brief', (s, budget) => briefNode(rt, s, { budget })))
    .addNode('ask_question', askQuestionNode)
    .addNode('find_facts', step('facts', 'Checking the facts', (s, budget) => factsNode(rt, s, { budget })))
    .addNode('approve_brief', approveBriefNode(rt))
    .addNode('pick_library', step('pick_library', 'Choosing references', (s) => pickLibraryNode(rt, s)))
    .addNode('make_concepts', step('concepts', 'Finding three ideas', async (s, budget, config) => {
      try {
        return await conceptsNode(rt, s, { budget });
      } catch (err) {
        // "Three more" failing must not cost the user the concepts already made: back to the picker with an error.
        if (!s.concepts.length) throw err;
        const error = { node: 'concepts', message: `Could not make more concepts: ${err instanceof Error ? err.message : String(err)}`, retryable: true };
        emitter(config)({ type: 'error', error });
        return { errors: [error] };
      }
    }))
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .addNode('branch', (async (s: GraphState & { sendConceptId: string }, config: LangGraphRunnableConfig) =>
      runBranch(rt, s, s.sendConceptId, emitter(config), budgetFor(s))) as any)
    .addNode('pick_concept', pickConceptNode)
    .addNode('build_carousel', step('build_carousel', 'Designing the other pages', (s, budget, config) =>
      buildCarouselNode(rt, s, { budget, sink: { emit: emitter(config) } })))
    .addNode('finalize', step('finalize', 'Saving the design', (s, _budget, config) => finalizeNode(rt, s, emitter(config))))
    .addNode('claim_check', step('claim_check', 'Checking the words', (s, budget, config) =>
      claimCheckNode(rt, s, { budget, sink: { emit: emitter(config) } })))
    .addEdge(START, 'ingest')
    .addConditionalEdges('ingest', (s) => (s.halt ? END : 'write_brief'), ['write_brief', END])
    .addConditionalEdges('write_brief', (s) => (s.brief?.missing && !s.answer ? 'ask_question' : 'find_facts'), ['ask_question', 'find_facts'])
    .addEdge('ask_question', 'find_facts')
    .addEdge('find_facts', 'approve_brief')
    .addEdge('approve_brief', 'pick_library')
    .addEdge('pick_library', 'make_concepts')
    .addConditionalEdges('make_concepts', (s) => {
      const ids = newConcepts(s);
      return ids.length ? ids.map((id) => new Send('branch', { ...s, sendConceptId: id })) : 'pick_concept';
    }, ['branch', 'pick_concept'])
    .addEdge('branch', 'pick_concept')
    .addConditionalEdges('pick_concept', (s) => (s.pickAction === 'more' ? 'make_concepts' : s.input.format === 'carousel' ? 'build_carousel' : 'finalize'),
      ['make_concepts', 'build_carousel', 'finalize'])
    .addEdge('build_carousel', 'finalize')
    .addEdge('finalize', 'claim_check')
    .addEdge('claim_check', END);
  return graph.compile({ checkpointer: SqliteSaver.fromConnString(join(rt.workspace, 'checkpoints.sqlite')) });
}

export type GenerationGraph = ReturnType<typeof buildGenerationGraph>;

const cache = new WeakMap<Runtime, GenerationGraph>();
/** One compiled graph (and SQLite connection) per runtime. */
export function generationGraph(rt: Runtime): GenerationGraph {
  let g = cache.get(rt);
  if (!g) { g = buildGenerationGraph(rt); cache.set(rt, g); }
  return g;
}
