import { renderPage, type RenderCtx } from '@vb/renderer';
import { CANVAS, DesignSchema, type BlockNode, type BrandKit, type Claim, type Design, type DesignDraft, type Fact, type LostItem, type Page, type Source } from '@vb/schema';
import { hydrateBaseline } from './baseline.ts';
import { ensureFooter, sourceLabel } from './footer.ts';
import { createIdGen } from './ids.ts';
import { roundTrip, type Diff } from './roundTrip.ts';
import { sanitise } from './sanitise.ts';
import { toDesignPage } from './toDesign.ts';

export type DraftToDesignArgs = {
  ctx: RenderCtx; brand: BrandKit; format: 'single' | 'carousel'; theme: string; screenshot: (html: string) => Promise<Buffer>;
  /** pixelDiff from @vb/measure/node (the converter may not import measure). */
  diff: Diff;
  iconSearch: (q: string) => string | null; assetIds: Set<string>; sources: Source[]; facts: Fact[];
  /** First id number to use (build_carousel continues after the cover). */
  firstId?: number;
};

export type ConvertedDesign = {
  design: Design; lost: LostItem[]; roundTrip: { pageId: string; percent: number; diffPixels: number }[]; overLimit: boolean;
};

const blockRoot = (id: string, brand: BrandKit) => ({
  id, tag: 'div', name: 'Page',
  style: { padding: `${brand.spacing.margin}px ${brand.spacing.margin}px ${brand.spacing.margin + 80}px`, display: 'flex', 'flex-direction': 'column', 'justify-content': 'center' },
});

/**
 * Per page: sanitise → baseline A → toDesignPage → render B → pixel difference; only then the footer is added.
 * Returns a validated Design (throws when the result does not validate).
 */
export async function draftToDesign(draft: DesignDraft, args: DraftToDesignArgs): Promise<ConvertedDesign> {
  const ids = createIdGen(args.firstId ?? 1);
  const lost: LostItem[] = [];
  const claims: Claim[] = [];
  const trips: ConvertedDesign['roundTrip'] = [];
  const pages: Page[] = [];
  let overLimit = false;
  const shell = (page: Page): Design => ({
    schemaVersion: 1, version: 1, format: { kind: args.format, w: CANVAS.w, h: CANVAS.h }, theme: args.theme, tokens: draft.tokens,
    pages: [page], claims: [], motion: null, nextId: ids.peek(), lockedTokens: [],
  });

  for (const [i, p] of draft.pages.entries()) {
    const role = draft.pagePlan?.[i]?.role;
    let root: Page['root'];
    let pageClaims: Claim[] = [];
    if (p.block) {
      root = { ...blockRoot(ids.next('n'), args.brand), children: [{ ...p.block, id: ids.next('n') } as BlockNode] };
      trips.push({ pageId: p.id, percent: 0, diffPixels: 0 });
    } else {
      const clean = sanitise(p.html ?? '');
      lost.push(...clean.lost);
      overLimit ||= clean.overLimit;
      const baselineHtml = hydrateBaseline(clean.html, { ctx: args.ctx, tokens: draft.tokens, background: p.background, pageId: p.id, iconSearch: args.iconSearch, assetIds: args.assetIds });
      const conv = toDesignPage(clean.html, { ids, iconSearch: args.iconSearch, assetIds: args.assetIds, pageId: p.id });
      lost.push(...conv.lost);
      pageClaims = conv.claims;
      const page: Page = { id: p.id, ...(role ? { role } : {}), ...(p.footerNote ? { footerNote: p.footerNote } : {}), background: p.background, root: conv.root };
      const designHtml = renderPage(shell(page), p.id, args.ctx);
      const t = await roundTrip({ baselineHtml, designHtml, screenshot: args.screenshot, diff: args.diff });
      trips.push({ pageId: p.id, ...t });
      root = conv.root;
    }
    const label = pageClaims.length ? sourceLabel(args.sources, draft.usedFactIds, args.facts) : null;
    root = ensureFooter(root, { brand: args.brand, sourceLabel: label, footerNote: p.footerNote ?? null, ids });
    claims.push(...pageClaims);
    pages.push({ id: p.id, ...(role ? { role } : {}), ...(p.footerNote ? { footerNote: p.footerNote } : {}), background: p.background, root });
  }
  const pageNumbers = pages.map((p) => Number(p.id.replace(/^p/, '')) || 0);
  const design: Design = {
    schemaVersion: 1, version: 1, format: { kind: args.format, w: CANVAS.w, h: CANVAS.h }, theme: args.theme, tokens: draft.tokens,
    pages, claims, motion: null, nextId: Math.max(ids.peek(), ...pageNumbers.map((n) => n + 1)), lockedTokens: [],
  };
  const parsed = DesignSchema.safeParse(design);
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!;
    throw new Error(`converted design is invalid: ${issue.path.join('.')}: ${issue.message}`);
  }
  return { design, lost, roundTrip: trips, overLimit };
}
