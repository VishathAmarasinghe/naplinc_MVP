import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import { renderPage } from '@vb/renderer';
import { MAX_FIX_ROUNDS, type CheckItem, type CostEntry, type RunEvent } from '@vb/schema';
import { BudgetExceededError, type RunBudget } from '../models/budget.ts';
import type { ImagePart } from '../models/messages.ts';
import { checkNodeV1 } from '../nodes/check.ts';
import { convertNode } from '../nodes/convert.ts';
import { designNode, draftHtml } from '../nodes/design.ts';
import { fallbackNode, fixNode } from '../nodes/fix.ts';
import { serverRenderCtx } from '../renderCtx.ts';
import { designReview, REVIEW_MAX_PAGES } from '../review/designReview.ts';
import type { Runtime } from '../runtime.ts';
import { thumbnailUrl } from './interrupts.ts';
import type { BranchReview, BranchSnapshot, BranchState, BranchStatus, GraphState } from './types.ts';

const BranchAnnotation = Annotation.Root({
  b: Annotation<BranchState>({ reducer: (a, u) => ({ ...a, ...u }) }),
  costs: Annotation<CostEntry[]>({ reducer: (a, u) => a.concat(u), default: () => [] }),
  /** Screenshots from the last review, handed to the fix step (not part of the saved branch). */
  images: Annotation<ImagePart[]>({ reducer: (_a, u) => u, default: () => [] }),
});

type Emit = (e: RunEvent) => void;
const sum = (costs: CostEntry[]) => Math.round(costs.reduce((t, c) => t + c.usd, 0) * 1e6) / 1e6;
const errorsOf = (s: Pick<BranchSnapshot, 'report'>) => s.report.items.filter((i) => i.severity === 'error').length;
/** "concept 2" for c2, for the chat's step labels. */
const conceptName = (id: string) => `concept ${id.replace(/^c/, '')}`;

export const COST_CAP_NOTE = 'cost cap reached: showing the best round so far';

/** The status a branch ends with when its last review passed. */
function readyStatus(b: BranchState): BranchStatus {
  if (b.fellBack) return 'fallback';
  return b.rounds > 0 ? 'ready_after_fix' : 'ready';
}

/** The current round as a snapshot, when it was converted and checked. */
function snapshotOf(b: BranchState): BranchSnapshot | null {
  const report = b.reports.at(-1);
  if (!b.draft || !b.design || !report) return null;
  return { round: b.attempt ?? 0, draft: b.draft, design: b.design, lost: b.lost, ...(b.overLimit !== undefined ? { overLimit: b.overLimit } : {}), roundTrip: b.roundTrip, report };
}

/** The branch put back on its best round, for a loop that stops early. */
function restoreBest(b: BranchState): Partial<BranchState> {
  const best = b.best;
  if (!best) return {};
  return {
    draft: best.draft, design: best.design, lost: best.lost, overLimit: best.overLimit, roundTrip: best.roundTrip,
    reports: [...b.reports.filter((r) => r !== best.report), best.report],
  };
}

/**
 * Pages to redo in a fix round: pages with a measured error or a P0/P1 finding the designer can fix. When nothing names a
 * page (a failed review with only P2 findings and low scores), every reviewed page.
 */
export function pagesToFix(b: BranchState, reviewed: string[]): string[] {
  const report = b.reports.at(-1);
  const named = new Set<string>([
    ...(report?.items ?? []).filter((i) => i.severity === 'error').map((i) => i.pageId),
    ...(b.review?.findings ?? []).filter((f) => f.priority !== 'P2' && !f.needsUser).map((f) => f.pageId),
  ]);
  const pages = (b.draft?.pages ?? []).map((p) => p.id);
  const out = pages.filter((id) => named.has(id));
  return out.length ? out : reviewed.filter((id) => pages.includes(id));
}

/** Pages the visual review looks at: pages with a measured error first, then the first pages, at most REVIEW_MAX_PAGES. */
export function pagesToReview(b: BranchState): string[] {
  const pages = (b.design?.pages ?? []).map((p) => p.id);
  const flagged = new Set((b.reports.at(-1)?.items ?? []).filter((i) => i.severity === 'error').map((i) => i.pageId));
  return [...pages.filter((id) => flagged.has(id)), ...pages.filter((id) => !flagged.has(id))].slice(0, REVIEW_MAX_PAGES);
}

/** concepts/<id>/rounds/<R>/: the round's HTML, check report, review and screenshot. Best effort: a write error never fails the branch. */
async function saveRound(rt: Runtime, s: GraphState, b: BranchState, review: BranchReview | null, images: ImagePart[]): Promise<void> {
  const dir = `concepts/${b.conceptId}/rounds/${b.attempt ?? 0}`;
  try {
    if (b.draft) await rt.store.writeProjectFile(s.projectId, `${dir}/design.html`, draftHtml(b.draft.pages));
    const report = b.reports.at(-1);
    if (report) await rt.store.writeProjectFile(s.projectId, `${dir}/checks.json`, JSON.stringify(report, null, 2));
    if (review) await rt.store.writeProjectFile(s.projectId, `${dir}/review.json`, JSON.stringify(review, null, 2));
    if (images[0]) await rt.store.writeProjectFile(s.projectId, `${dir}/render.png`, images[0].png);
  } catch { /* the round files are for people reading the run */ }
}

/** One visual review of the branch's current round. Null when the review could not run (the checks then decide). */
async function reviewRound(rt: Runtime, s: GraphState, b: BranchState, budget: RunBudget): Promise<{ review: BranchReview | null; images: ImagePart[]; costs: CostEntry[]; capped: boolean }> {
  const report = b.reports.at(-1)!;
  const pageIds = pagesToReview(b);
  try {
    const r = await designReview(rt, {
      projectId: s.projectId, runId: s.runId, design: b.design!, pageIds, request: 'Generate the post from the brief.', budget, round: (b.attempt ?? 0) + 1,
      node: 'visual_review', branch: b.conceptId, checks: report.items,
      context: { mode: 'generation', coreMessage: s.brief?.coreMessage ?? '', idea: b.concept.idea, archetype: b.concept.archetype, headline: b.concept.headline },
    });
    return { review: { passed: r.passed, scores: r.scores, findings: r.findings, summary: r.summary }, images: r.images, capped: false, costs: [r.cost] };
  } catch (err) {
    return { review: null, images: [], costs: [], capped: err instanceof BudgetExceededError };
  }
}

/**
 * One concept's generation branch as a small graph of its own (SYSTEM-CHANGES §6). A state with a draft starts at
 * convert (build_carousel's full carousel); one without starts at design:
 * design → convert → check → visual_review; a failed review goes to fix (at most MAX_FIX_ROUNDS), then the smart-block
 * fallback, then needs_fix. The cost cap, a fix that cannot be converted, or a model failure stop the loop on the best
 * round so far. It has no checkpointer: the parent's branch node is the unit that is saved.
 */
export function branchGraph(rt: Runtime, s: GraphState, emit: Emit, budget: RunBudget) {
  type StepOut = { b: Partial<BranchState> & BranchState; costs?: CostEntry[]; images?: ImagePart[] };
  const step = (node: string, label: string, branch: string, fn: () => Promise<StepOut>) => async (): Promise<StepOut> => {
    emit({ type: 'step_started', node, branch, label });
    const t0 = Date.now();
    const out = await fn();
    emit({ type: 'step_done', node, branch, label, ms: Date.now() - t0, usd: sum(out.costs ?? []) });
    return out;
  };
  /**
   * Ends the loop on the best round so far. It is ready only when its checks passed and its review did not fail (a
   * round the cost cap stopped before review counts on its checks alone); otherwise needs_fix.
   */
  const stop = (b: BranchState, note?: string): BranchState => {
    const best = b.best;
    const passed = !!best && best.report.passed && best.reviewPassed !== false;
    return { ...b, ...restoreBest(b), status: passed ? readyStatus(b) : 'needs_fix', ...(note ? { reason: [b.reason, note].filter(Boolean).join('; ') } : {}) };
  };

  return new StateGraph(BranchAnnotation)
    .addNode('design', async (st) => step('design', 'Designing', st.b.conceptId, async () => {
      const r = await designNode(rt, s, st.b, { budget });
      return { b: { ...st.b, draft: r.draft, attempt: 0 }, costs: r.costs };
    })())
    .addNode('convert', async (st) => step('convert', 'Converting', st.b.conceptId, async () => {
      const out = await convertNode(rt, s, st.b);
      // A fix or fallback that cannot be converted ends the loop on the best round; a first draft that cannot fails the branch.
      if (out.status === 'failed' && st.b.best) return { b: stop({ ...st.b, reason: out.reason }, 'a fix round could not be converted') };
      return { b: { ...st.b, ...out } };
    })())
    .addNode('check', async (st) => step('check', 'Checking', st.b.conceptId, async () => {
      const report = await checkNodeV1(rt, st.b, s);
      const b = { ...st.b, reports: [...st.b.reports, report] };
      const snap = snapshotOf(b)!;
      const best = !b.best || errorsOf(snap) <= errorsOf(b.best) ? snap : b.best;
      const tied = b.best && errorsOf(snap) === errorsOf(b.best) ? b.best : undefined;
      return { b: { ...b, best, earlierBest: tied } };
    })())
    .addNode('visual_review', async (st) => step('visual_review', `Reviewing ${conceptName(st.b.conceptId)}`, st.b.conceptId, async () => {
      const r = await reviewRound(rt, s, st.b, budget);
      const round = st.b.attempt ?? 0;
      emit({ type: 'review_done', branch: st.b.conceptId, round, passed: r.review ? r.review.passed : st.b.reports.at(-1)!.passed, ...(r.review ? { scores: { ...r.review.scores } } : {}) });
      // Without a review the measured checks decide.
      const passed = r.review ? r.review.passed : st.b.reports.at(-1)!.passed;
      let best = st.b.best;
      if (best && best.round === round && r.review) {
        best = { ...best, reviewPassed: passed, reviewScore: Object.values(r.review.scores).reduce((a, v) => a + v, 0) };
        // As many errors as an earlier round and lower scores: the earlier one stays (a sparse fallback must not replace it).
        const before = st.b.earlierBest;
        if (!passed && before?.reviewScore !== undefined && before.reviewScore > best.reviewScore!) best = before;
      }
      let b: BranchState = { ...st.b, review: r.review, ...(best ? { best } : {}) };
      await saveRound(rt, s, b, r.review, r.images);
      if (r.capped) return { b: stop(b, COST_CAP_NOTE), costs: r.costs };
      if (passed) b = { ...b, status: readyStatus(b) };
      else if (b.fellBack) b = stop(b);
      return { b, costs: r.costs, images: r.images };
    })())
    .addNode('fix', async (st) => {
      const round = st.b.rounds + 1;
      emit({ type: 'fix_started', branch: st.b.conceptId, round });
      return step('fix', `Fixing ${conceptName(st.b.conceptId)}, round ${round}`, st.b.conceptId, async () => {
        const reviewed = st.images.map((i) => i.caption);
        const pageIds = pagesToFix(st.b, reviewed.length ? reviewed : pagesToReview(st.b));
        const report = st.b.reports.at(-1)!;
        try {
          const r = await fixNode(rt, s, st.b, {
            round, pageIds,
            items: report.items.filter((i: CheckItem) => pageIds.includes(i.pageId)),
            findings: (st.b.review?.findings ?? []).filter((f) => pageIds.includes(f.pageId)),
            images: st.images.filter((i) => pageIds.includes(i.caption)),
          }, { budget });
          return { b: { ...st.b, draft: r.draft, rounds: round, attempt: (st.b.attempt ?? 0) + 1 }, costs: r.costs };
        } catch (err) {
          return { b: stop(st.b, err instanceof BudgetExceededError ? COST_CAP_NOTE : `fix round ${round} failed: ${err instanceof Error ? err.message : String(err)}`) };
        }
      })();
    })
    .addNode('fallback', async (st) => {
      emit({ type: 'fix_started', branch: st.b.conceptId, round: st.b.rounds + 1, fallback: true });
      return step('fallback', `Redrawing ${conceptName(st.b.conceptId)} as a smart block`, st.b.conceptId, async () => {
        const pageIds = pagesToFix(st.b, st.images.map((i) => i.caption));
        try {
          const r = await fallbackNode(rt, s, st.b, { pageIds }, { budget });
          return { b: { ...st.b, draft: r.draft, fellBack: true, attempt: (st.b.attempt ?? 0) + 1 }, costs: r.costs };
        } catch (err) {
          return { b: stop(st.b, err instanceof BudgetExceededError ? COST_CAP_NOTE : `fallback failed: ${err instanceof Error ? err.message : String(err)}`) };
        }
      })();
    })
    // A branch that already has a draft (the full carousel from build_carousel) starts at convert.
    .addConditionalEdges(START, (st) => (st.b.draft ? 'convert' : 'design'), ['design', 'convert'])
    .addEdge('design', 'convert')
    .addConditionalEdges('convert', (st) => (st.b.status === 'running' ? 'check' : END), ['check', END])
    .addEdge('check', 'visual_review')
    .addConditionalEdges('visual_review', (st) => {
      if (st.b.status !== 'running') return END;
      return st.b.rounds < MAX_FIX_ROUNDS ? 'fix' : 'fallback';
    }, ['fix', 'fallback', END])
    .addConditionalEdges('fix', (st) => (st.b.status === 'running' ? 'convert' : END), ['convert', END])
    .addConditionalEdges('fallback', (st) => (st.b.status === 'running' ? 'convert' : END), ['convert', END])
    .compile({ checkpointer: false });
}

/**
 * The parent graph's branch node for one concept: never throws (a failed branch never fails the run). After the
 * loop it saves the cover's screenshot and checks.json and announces the concept.
 */
export async function runBranch(rt: Runtime, s: GraphState, conceptId: string, emit: Emit, budget: RunBudget): Promise<Partial<GraphState>> {
  const concept = s.concepts.find((c) => c.id === conceptId)!;
  const start: BranchState = { conceptId, concept, lost: [], reports: [], rounds: 0, status: 'running', roundTrip: [] };
  let b: BranchState;
  let costs: CostEntry[] = [];
  try {
    const out = await branchGraph(rt, s, emit, budget).invoke({ b: start }, { recursionLimit: 64 });
    b = out.b;
    costs = out.costs;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    b = { ...start, status: 'failed', reason: message };
    emit({ type: 'error', error: { node: 'branch', branch: conceptId, message, retryable: false } });
    return { branches: { [conceptId]: b }, errors: [{ node: 'branch', branch: conceptId, message, retryable: false }] };
  }
  // The design and report on the branch are the ones shown; the snapshot was only for the loop.
  const { best: _best, earlierBest: _earlier, ...shown } = b;
  b = shown;
  const dir = `concepts/${conceptId}`;
  if (b.design && b.status !== 'failed') {
    try {
      await rt.store.writeProjectFile(s.projectId, `${dir}/design.json`, JSON.stringify(b.design, null, 2));
      if (b.draft) await rt.store.writeProjectFile(s.projectId, `${dir}/design.html`, draftHtml(b.draft.pages));
      const ctx = await serverRenderCtx(rt, s.projectId, 'export');
      const png = await rt.measurer.screenshot(renderPage(b.design, b.design.pages[0]!.id, ctx));
      await rt.store.writeProjectFile(s.projectId, `${dir}/render.png`, png);
      const report = b.reports.at(-1);
      if (report) await rt.store.writeProjectFile(s.projectId, `${dir}/checks.json`, JSON.stringify(report, null, 2));
      emit({ type: 'concept_ready', conceptId, idea: concept.idea, thumbnail: thumbnailUrl(s.projectId, conceptId, b.design) });
    } catch (err) {
      b = { ...b, status: 'failed', reason: `could not render the concept: ${err instanceof Error ? err.message : String(err)}` };
    }
  }
  return { branches: { [conceptId]: b }, costs, ...(b.status === 'failed' ? { errors: [{ node: 'branch', branch: conceptId, message: b.reason ?? 'failed', retryable: false }] } : {}) };
}
