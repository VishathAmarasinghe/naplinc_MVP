import { iconCandidates } from '@vb/assets';
import { draftToDesign } from '@vb/converter';
import { pixelDiff } from '@vb/measure/node';
import { ICON_CANDIDATES, type StyleSheet } from '@vb/schema';
import type { GraphState, BranchState, NodeCtx } from '../graph/types.ts';
import { serverRenderCtx } from '../renderCtx.ts';
import type { Runtime } from '../runtime.ts';

/**
 * Draft HTML → Design for one branch: sanitise, convert, round-trip check, footer. A draft that cannot become a valid
 * design is an answer (`failed`), not an exception. `footer: false`: no code-drawn footer (the design agent draws its
 * own). `sheet`: the fonts and theme of the carousel. `firstId`: slides converted apart get ids that never meet.
 */
export async function convertNode(rt: Runtime, s: GraphState, b: BranchState, _ctx: NodeCtx = {}, opts: { footer?: boolean; sheet?: StyleSheet; firstId?: number } = {}): Promise<Partial<BranchState>> {
  if (!b.draft) return { status: 'failed', reason: 'no draft to convert' };
  const ctx = await serverRenderCtx(rt, s.projectId, 'export');
  const assetIds = new Set(Object.keys(await rt.store.listAssets(s.projectId)));
  try {
    const r = await draftToDesign(b.draft, {
      ctx, brand: rt.brand, format: opts.sheet || b.draft.pages.length > 1 ? 'carousel' : 'single', theme: opts.sheet ? opts.sheet.theme : b.draft.theme && rt.brand.themes[b.draft.theme] ? b.draft.theme : rt.brand.defaultTheme,
      screenshot: (html) => rt.measurer.screenshot(html), diff: pixelDiff,
      iconSearch: (q) => iconCandidates(rt.icons, q, ICON_CANDIDATES), assetIds, sources: s.sources, facts: s.facts,
      ...(opts.footer === false ? { footer: false } : {}), ...(opts.sheet ? { fonts: opts.sheet.fonts } : {}), ...(opts.firstId ? { firstId: opts.firstId } : {}),
    });
    return {
      design: r.design, lost: r.lost, overLimit: r.overLimit,
      roundTrip: r.roundTrip.map((t) => ({ pageId: t.pageId, percent: t.percent })),
    };
  } catch (e) {
    return { status: 'failed', reason: e instanceof Error ? e.message : String(e) };
  }
}
