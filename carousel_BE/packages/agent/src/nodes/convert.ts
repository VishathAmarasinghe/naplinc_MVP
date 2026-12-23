import { iconCandidates } from '@vb/assets';
import { draftToDesign } from '@vb/converter';
import { pixelDiff } from '@vb/measure/node';
import { ICON_CANDIDATES } from '@vb/schema';
import type { GraphState, BranchState, NodeCtx } from '../graph/types.ts';
import { serverRenderCtx } from '../renderCtx.ts';
import type { Runtime } from '../runtime.ts';
import { withSwipeNotes } from './design.ts';

/**
 * Draft HTML → Design for one branch: sanitise, convert, round-trip check, footer. Writes concepts/<id>/design.json
 * and lost.json. A draft that cannot become a valid design fails the branch (the run keeps the other concepts).
 * `footer: false`: no code-drawn footer (the design agent draws its own).
 */
export async function convertNode(rt: Runtime, s: GraphState, b: BranchState, _ctx: NodeCtx = {}, opts: { footer?: boolean } = {}): Promise<Partial<BranchState>> {
  if (!b.draft) return { status: 'failed', reason: 'no draft to convert' };
  const ctx = await serverRenderCtx(rt, s.projectId, 'export');
  const assetIds = new Set(Object.keys(await rt.store.listAssets(s.projectId)));
  try {
    const r = await draftToDesign(s.input.format === 'carousel' ? withSwipeNotes(b.draft) : b.draft, {
      ctx, brand: rt.brand, format: s.input.format, theme: b.draft.theme && rt.brand.themes[b.draft.theme] ? b.draft.theme : rt.brand.defaultTheme,
      screenshot: (html) => rt.measurer.screenshot(html), diff: pixelDiff,
      iconSearch: (q) => iconCandidates(rt.icons, q, ICON_CANDIDATES), assetIds, sources: s.sources, facts: s.facts,
      ...(opts.footer === false ? { footer: false } : {}),
    });
    const dir = `concepts/${b.conceptId}`;
    await rt.store.writeProjectFile(s.projectId, `${dir}/design.json`, JSON.stringify(r.design, null, 2));
    await rt.store.writeProjectFile(s.projectId, `${dir}/lost.json`, JSON.stringify(r.lost, null, 2));
    return {
      design: r.design, lost: r.lost, overLimit: r.overLimit,
      roundTrip: r.roundTrip.map((t) => ({ pageId: t.pageId, percent: t.percent })),
    };
  } catch (e) {
    return { status: 'failed', reason: e instanceof Error ? e.message : String(e) };
  }
}
