import type { LangGraphRunnableConfig } from '@langchain/langgraph';
import { COST_CAP_USD, type RunEvent } from '@vb/schema';
import { RunBudget } from '../models/budget.ts';
import { ingest } from '../nodes/ingest.ts';
import { saidOnTemplates, settleLook } from '../look.ts';
import type { Runtime } from '../runtime.ts';
import { FetchError, type FetchOptions } from '../sources/fetchSource.ts';
import { observe, readable } from '../trace/langfuse.ts';
import { stepName } from '../trace/names.ts';
import { readTrace } from '../trace/trace.ts';
import type { GraphUpdate } from './state.ts';
import type { GraphState } from './types.ts';

/** What the steps of a run share: its budget, and the wrapper that times, prices and traces a step. */

export type GraphOptions = { fetch?: FetchOptions };

const budgets = new Map<string, RunBudget>();
/** The run's budget, rebuilt from the saved costs after a restart. */
export function budgetFor(s: Pick<GraphState, 'runId' | 'input' | 'costs'>): RunBudget {
  let b = budgets.get(s.runId);
  if (!b) {
    b = new RunBudget(COST_CAP_USD);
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
  const b = new RunBudget(COST_CAP_USD);
  for (const t of await readTrace(rt.store, s.projectId, s.runId)) {
    if (t.usd) b.add({ node: t.node, ...(t.branch ? { branch: t.branch } : {}), model: t.model, inputTokens: t.inputTokens, outputTokens: t.outputTokens, usd: t.usd, ms: t.ms });
  }
  budgets.set(s.runId, b);
}

export const emitter = (config: LangGraphRunnableConfig) => (e: RunEvent) => { config.writer?.(e); };

/** What a step works from, for its trace: the parts of the state that decide its result, not the whole state. */
function stepInput(node: string, s: GraphState): unknown {
  if (node === 'ingest') return s.input;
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
      o.update(() => { const { costs: _costs, ...rest } = update as Partial<GraphState>; return { output: readable(rest) }; });
      return update;
    });
    emit({ type: 'step_done', node, label, ms: Date.now() - t0, usd: budget.spentUsd });
    return { ...out, costs: budget.entries };
  };
}

/** Reads the user's input into sources; a link that cannot be read ends the run with needs_text. */
export const ingestStep = (rt: Runtime, opts: GraphOptions) => step('ingest', 'Reading the source', async (s) => {
  try {
    // Only a request is read for wishes; pasted notes and documents may speak of templates for another reason.
    const said = s.input.kind === 'idea' ? await saidOnTemplates(rt, s.input.text ?? '') : {};
    const chosen = { ...said, ...s.input.look };
    const look = await settleLook(rt, s.projectId, Object.keys(chosen).length ? chosen : undefined);
    return { sources: await ingest(rt, s.input, { projectId: s.projectId, runId: s.runId }, opts.fetch), ...(look ? { input: { ...s.input, look } } : {}) };
  } catch (err) {
    if (!(err instanceof FetchError)) throw err;
    return { halt: 'needs_text', errors: [{ node: 'ingest', message: `could not read the page (${err.reason})`, retryable: false }] };
  }
});
