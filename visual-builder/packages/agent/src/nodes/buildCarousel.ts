import { draftToDesign, sanitise } from '@vb/converter';
import { pixelDiff } from '@vb/measure/node';
import type { CostEntry, DesignDraft, RunEvent } from '@vb/schema';
import type { BranchState, GraphState, NodeCtx } from '../graph/types.ts';
import { serverRenderCtx } from '../renderCtx.ts';
import type { Runtime } from '../runtime.ts';
import { checkNodeV1 } from './check.ts';
import { draftHtml } from './design.ts';
import { designPage, type PageExample } from './designPage.ts';

const PARALLEL_PAGES = 4;

/** Runs `fn` over `items` with at most `limit` running at once, keeping the input order in the results. */
async function pool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  }));
  return out;
}

const exampleOf = (label: string, page: DesignDraft['pages'][number]): PageExample => ({ label, html: sanitise(draftHtml([page])).html });

/** The other pages of one concept's carousel, then convert and check of the whole design. Never throws. */
async function buildOne(rt: Runtime, s: GraphState, b: BranchState, ctx: NodeCtx): Promise<{ branch: BranchState; costs: CostEntry[] }> {
  const emit = (e: RunEvent) => ctx.sink?.emit(e);
  const draft = b.draft!;
  const plan = draft.pagePlan ?? b.concept.pages ?? [];
  const total = plan.length;
  const costs: CostEntry[] = [];
  const used = new Set(draft.usedFactIds);
  const missing: string[] = [];
  const cover = draft.pages[0]!;

  const make = async (n: number, examples: PageExample[]) => {
    const p = plan[n - 1]!;
    emit({ type: 'step_started', node: 'design_page', branch: b.conceptId, label: `Page ${n}` });
    const t0 = Date.now();
    let last: unknown;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const r = await designPage(rt, s, b, { n, total, plan: p, examples }, ctx);
        costs.push(r.cost);
        r.usedFactIds.forEach((id) => used.add(id));
        emit({ type: 'step_done', node: 'design_page', branch: b.conceptId, label: `Page ${n}`, ms: Date.now() - t0, usd: r.cost.usd });
        return r.page;
      } catch (err) { last = err; }
    }
    missing.push(`left out page ${n} of ${total} (${p.role}): ${last instanceof Error ? last.message : String(last)}`);
    emit({ type: 'step_done', node: 'design_page', branch: b.conceptId, label: `Page ${n} left out`, ms: Date.now() - t0 });
    return null;
  };

  const coverExample = exampleOf('Cover', cover);
  const second = total >= 2 ? await make(2, [coverExample]) : null;
  const examples = second ? [coverExample, exampleOf('Page 2', second)] : [coverExample];
  const rest = await pool(Array.from({ length: Math.max(0, total - 2) }, (_, i) => i + 3), PARALLEL_PAGES, (n) => make(n, examples));
  const built = [{ n: 1, page: cover }, ...[second, ...rest].map((page, i) => ({ n: i + 2, page })).filter((x) => x.page)] as { n: number; page: DesignDraft['pages'][number] }[];
  const approved = new Set(s.facts.filter((f) => f.approved).map((f) => f.id));
  const full: DesignDraft = {
    ...draft, pages: built.map((x) => x.page), pagePlan: built.map((x) => plan[x.n - 1]!).filter(Boolean),
    usedFactIds: [...used].filter((id) => approved.has(id)),
  };
  const reason = missing.length ? missing.join('; ') : undefined;
  try {
    const conv = await draftToDesign(full, {
      ctx: await serverRenderCtx(rt, s.projectId, 'export'), brand: rt.brand, format: 'carousel', theme: rt.brand.defaultTheme,
      screenshot: (html) => rt.measurer.screenshot(html), diff: pixelDiff,
      iconSearch: (q) => rt.icons.search(q, 1)[0]?.name ?? null, assetIds: new Set(Object.keys(await rt.store.listAssets(s.projectId))),
      sources: s.sources, facts: s.facts,
    });
    let next: BranchState = {
      ...b, draft: full, design: conv.design, lost: conv.lost, overLimit: conv.overLimit,
      roundTrip: conv.roundTrip.map((t) => ({ pageId: t.pageId, percent: t.percent })), ...(reason ? { reason } : {}),
    };
    const report = await checkNodeV1(rt, next, s);
    next = { ...next, reports: [...b.reports, report], status: report.passed ? 'passed' : 'needs_fix' };
    const dir = `concepts/${b.conceptId}`;
    await rt.store.writeProjectFile(s.projectId, `${dir}/design.html`, draftHtml(full.pages));
    await rt.store.writeProjectFile(s.projectId, `${dir}/design.json`, JSON.stringify(conv.design, null, 2));
    await rt.store.writeProjectFile(s.projectId, `${dir}/lost.json`, JSON.stringify(conv.lost, null, 2));
    await rt.store.writeProjectFile(s.projectId, `${dir}/checks.json`, JSON.stringify(report, null, 2));
    return { branch: next, costs };
  } catch (err) {
    // keep the cover-only design so the user still gets the concept
    const why = `could not build the carousel: ${err instanceof Error ? err.message : String(err)}`;
    return { branch: { ...b, reason: [reason, why].filter(Boolean).join('; ') }, costs };
  }
}

/** build_carousel: the full carousel for the chosen concept (every chosen concept in batch mode). */
export async function buildCarouselNode(rt: Runtime, s: GraphState, ctx: NodeCtx = {}): Promise<Partial<GraphState>> {
  const ids = s.mode === 'batch' ? s.chosenConceptIds ?? [] : s.chosenConceptId ? [s.chosenConceptId] : [];
  const targets = ids.map((id) => s.branches[id]).filter((b): b is BranchState => !!b?.draft && b.status !== 'failed');
  const results = await Promise.all(targets.map((b) => buildOne(rt, s, b, ctx)));
  return {
    branches: Object.fromEntries(results.map((r) => [r.branch.conceptId, r.branch])),
    costs: results.flatMap((r) => r.costs),
  };
}
