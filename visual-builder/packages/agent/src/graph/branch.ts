import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import { renderPage } from '@vb/renderer';
import type { CostEntry, RunEvent } from '@vb/schema';
import type { RunBudget } from '../models/budget.ts';
import { checkNodeV1 } from '../nodes/check.ts';
import { convertNode } from '../nodes/convert.ts';
import { designNode } from '../nodes/design.ts';
import { serverRenderCtx } from '../renderCtx.ts';
import type { Runtime } from '../runtime.ts';
import { thumbnailUrl } from './interrupts.ts';
import type { BranchState, GraphState } from './types.ts';

const BranchAnnotation = Annotation.Root({
  b: Annotation<BranchState>({ reducer: (a, u) => ({ ...a, ...u }) }),
  costs: Annotation<CostEntry[]>({ reducer: (a, u) => a.concat(u), default: () => [] }),
});

type Emit = (e: RunEvent) => void;
const sum = (costs: CostEntry[]) => Math.round(costs.reduce((t, c) => t + c.usd, 0) * 1e6) / 1e6;

/**
 * design → convert → check for one concept, as a small graph of its own (spec 06 adds fix and fallback edges).
 * It has no checkpointer: the parent's branch node is the unit that is saved.
 */
export function branchGraph(rt: Runtime, s: GraphState, emit: Emit, budget: RunBudget) {
  type StepOut = { b: BranchState; costs?: CostEntry[] };
  const step = (node: string, label: string, branch: string, fn: () => Promise<StepOut>) => async (): Promise<StepOut> => {
    emit({ type: 'step_started', node, branch, label });
    const t0 = Date.now();
    const out = await fn();
    emit({ type: 'step_done', node, branch, label, ms: Date.now() - t0, usd: sum(out.costs ?? []) });
    return out;
  };
  return new StateGraph(BranchAnnotation)
    .addNode('design', async (st) => step('design', 'Designing', st.b.conceptId, async () => {
      const r = await designNode(rt, s, st.b, { budget });
      return { b: { ...st.b, draft: r.draft }, costs: r.costs };
    })())
    .addNode('convert', async (st) => step('convert', 'Converting', st.b.conceptId, async () => ({ b: { ...st.b, ...(await convertNode(rt, s, st.b)) } }))())
    .addNode('check', async (st) => step('check', 'Checking', st.b.conceptId, async () => {
      const report = await checkNodeV1(rt, st.b, s);
      return { b: { ...st.b, reports: [...st.b.reports, report], status: report.passed ? 'passed' as const : 'needs_fix' as const } };
    })())
    .addEdge(START, 'design')
    .addEdge('design', 'convert')
    .addConditionalEdges('convert', (st) => (st.b.status === 'failed' ? END : 'check'), ['check', END])
    .addEdge('check', END)
    .compile({ checkpointer: false });
}

/**
 * The parent graph's branch node for one concept: never throws (a failed branch never fails the run). After the
 * checks it saves the cover's screenshot and checks.json and announces the concept.
 */
export async function runBranch(rt: Runtime, s: GraphState, conceptId: string, emit: Emit, budget: RunBudget): Promise<Partial<GraphState>> {
  const concept = s.concepts.find((c) => c.id === conceptId)!;
  const start: BranchState = { conceptId, concept, lost: [], reports: [], rounds: 0, status: 'running', roundTrip: [] };
  let b: BranchState;
  let costs: CostEntry[] = [];
  try {
    const out = await branchGraph(rt, s, emit, budget).invoke({ b: start });
    b = out.b;
    costs = out.costs;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    b = { ...start, status: 'failed', reason: message };
    emit({ type: 'error', error: { node: 'branch', branch: conceptId, message, retryable: false } });
    return { branches: { [conceptId]: b }, errors: [{ node: 'branch', branch: conceptId, message, retryable: false }] };
  }
  const dir = `concepts/${conceptId}`;
  if (b.design && b.status !== 'failed') {
    try {
      const ctx = await serverRenderCtx(rt, s.projectId, 'export');
      const png = await rt.measurer.screenshot(renderPage(b.design, b.design.pages[0]!.id, ctx));
      await rt.store.writeProjectFile(s.projectId, `${dir}/render.png`, png);
      const report = b.reports.at(-1);
      if (report) await rt.store.writeProjectFile(s.projectId, `${dir}/checks.json`, JSON.stringify(report, null, 2));
      emit({ type: 'concept_ready', conceptId, idea: concept.idea, thumbnail: thumbnailUrl(s.projectId, conceptId) });
    } catch (err) {
      b = { ...b, status: 'failed', reason: `could not render the concept: ${err instanceof Error ? err.message : String(err)}` };
    }
  }
  return { branches: { [conceptId]: b }, costs, ...(b.status === 'failed' ? { errors: [{ node: 'branch', branch: conceptId, message: b.reason ?? 'failed', retryable: false }] } : {}) };
}
