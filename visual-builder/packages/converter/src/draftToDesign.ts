import { renderPage, type RenderCtx } from '@vb/renderer';
import { CANVAS, DesignSchema, type BlockNode, type BrandKit, type Claim, type ElementNode, type Design, type DesignDraft, type DesignFonts, type Fact, type LostItem, type Page, type Source } from '@vb/schema';
import { hydrateBaseline } from './baseline.ts';
import { ensureFooter, sourceLabel } from './footer.ts';
import { createIdGen } from './ids.ts';
import { roundTrip, type Diff } from './roundTrip.ts';
import { sanitise } from './sanitise.ts';
import { withRealIcons, type IconSearch } from './placeholders.ts';
import { toDesignPage } from './toDesign.ts';

export type DraftToDesignArgs = {
  ctx: RenderCtx; brand: BrandKit; format: 'single' | 'carousel'; theme: string; screenshot: (html: string) => Promise<Buffer>;
  /** pixelDiff from @vb/measure/node (the converter may not import measure). */
  diff: Diff;
  iconSearch: IconSearch; assetIds: Set<string>; sources: Source[]; facts: Fact[];
  /** First id number to use (build_carousel continues after the cover). */
  firstId?: number;
  /** Add the footer code draws (default true). False for the design agent, which draws its own. */
  footer?: boolean;
  /** The font of each job; left out, the brand's. */
  fonts?: DesignFonts;
};

export type ConvertedDesign = {
  design: Design; lost: LostItem[]; roundTrip: { pageId: string; percent: number; diffPixels: number }[]; overLimit: boolean;
};

const blockRoot = (id: string, brand: BrandKit) => ({
  id, tag: 'div', name: 'Page',
  style: { padding: `${brand.spacing.margin}px ${brand.spacing.margin}px ${brand.spacing.margin + 80}px`, display: 'flex', 'flex-direction': 'column', 'justify-content': 'center' },
});

/**
 * A block's data with fresh item ids. The model names its own ("p1", "step1"), which can be another page's items or the
 * page itself, and one clash makes the whole design invalid (live run 2026-12-20).
 */
function withFreshItemIds(data: unknown, next: () => string): unknown {
  if (Array.isArray(data)) return data.map((x) => withFreshItemIds(x, next));
  if (!data || typeof data !== 'object') return data;
  return Object.fromEntries(Object.entries(data).map(([k, v]) => [k, k === 'id' && typeof v === 'string' ? next() : withFreshItemIds(v, next)]));
}

/** Characters a headline may have at the display size (two lines); a longer one takes the next step down. */
const DISPLAY_HEADLINE_CHARS = 38;

const headlineNode = (id: string, text: string, brand: BrandKit): ElementNode => ({
  id, tag: 'h1', name: 'Headline', role: 'headline', runs: [{ text }],
  style: {
    'font-size': `${text.length <= DISPLAY_HEADLINE_CHARS ? brand.typeScale.display : brand.typeScale.h1}px`,
    'font-weight': '800', 'line-height': '1.05', 'letter-spacing': '-2px', 'text-wrap': 'balance',
  },
});

/** The background without pictures the project does not have; a page that loses its only base layer gets the theme's background. */
function knownPictures(layers: Page['background'], assetIds: Set<string>, onLost: (asset: string) => void): Page['background'] {
  const kept = layers.filter((l) => l.type !== 'image' || assetIds.has(l.asset) || (onLost(l.asset), false));
  if (kept.length === layers.length || kept.some((l) => l.type === 'solid' || l.type === 'gradient' || l.type === 'image')) return kept;
  return [{ type: 'solid', color: '$bg' }, ...kept];
}

/**
 * Per page: sanitise → baseline A → toDesignPage → render B → pixel difference; only then the footer is added (unless
 * `footer` is false).
 * Returns a validated Design (throws when the result does not validate).
 */
export async function draftToDesign(draft: DesignDraft, args: DraftToDesignArgs): Promise<ConvertedDesign> {
  const ids = createIdGen(args.firstId ?? 1);
  const lost: LostItem[] = [];
  const claims: Claim[] = [];
  const trips: ConvertedDesign['roundTrip'] = [];
  const pages: Page[] = [];
  let overLimit = false;
  const fonts = args.fonts ? { fonts: args.fonts } : {};
  const shell = (page: Page): Design => ({
    schemaVersion: 1, version: 1, format: { kind: args.format, w: CANVAS.w, h: CANVAS.h }, theme: args.theme, tokens: draft.tokens, ...fonts,
    pages: [page], claims: [], motion: null, nextId: ids.peek(), lockedTokens: [],
  });

  for (const [i, p] of draft.pages.entries()) {
    const role = draft.pagePlan?.[i]?.role;
    const background = knownPictures(p.background, args.assetIds, (asset) => lost.push({ kind: 'placeholder', what: `background image "${asset}"`, where: p.id, reason: 'unknown image asset; left out' }));
    let root: Page['root'];
    let pageClaims: Claim[] = [];
    if (p.block) {
      const page = blockRoot(ids.next('n'), args.brand);
      const block = { ...p.block, data: withRealIcons(withFreshItemIds(p.block.data, () => ids.next('i')), args.iconSearch) };
      if (p.headline) {
        const headline = headlineNode(ids.next('n'), p.headline.text, args.brand);
        const { text: sentence, factIds } = p.headline;
        if (factIds.length || /\d/.test(sentence)) pageClaims = [{ nodeId: headline.id, factIds, sentence, kind: 'factual', status: 'unchecked' }];
        root = { ...page, style: { ...page.style, 'justify-content': 'flex-start', gap: '48px' }, children: [headline, { ...block, id: ids.next('n'), fill: true } as BlockNode] };
      } else {
        root = { ...page, children: [{ ...block, id: ids.next('n') } as BlockNode] };
      }
      trips.push({ pageId: p.id, percent: 0, diffPixels: 0 });
    } else {
      const clean = sanitise(p.html ?? '');
      lost.push(...clean.lost);
      overLimit ||= clean.overLimit;
      const baselineHtml = hydrateBaseline(clean.html, { ctx: args.ctx, tokens: draft.tokens, background, pageId: p.id, iconSearch: args.iconSearch, assetIds: args.assetIds, ...fonts });
      const conv = toDesignPage(clean.html, { ids, iconSearch: args.iconSearch, assetIds: args.assetIds, pageId: p.id });
      lost.push(...conv.lost);
      pageClaims = conv.claims;
      const page: Page = { id: p.id, ...(role ? { role } : {}), ...(p.footerNote ? { footerNote: p.footerNote } : {}), background, root: conv.root };
      const designHtml = renderPage(shell(page), p.id, args.ctx);
      const t = await roundTrip({ baselineHtml, designHtml, screenshot: args.screenshot, diff: args.diff });
      trips.push({ pageId: p.id, ...t });
      root = conv.root;
    }
    if (args.footer !== false) {
      const label = pageClaims.length ? sourceLabel(args.sources, draft.usedFactIds, args.facts) : null;
      root = ensureFooter(root, { brand: args.brand, sourceLabel: label, footerNote: p.footerNote ?? null, ids });
    }
    claims.push(...pageClaims);
    pages.push({ id: p.id, ...(role ? { role } : {}), ...(p.footerNote ? { footerNote: p.footerNote } : {}), background, root });
  }
  const pageNumbers = pages.map((p) => Number(p.id.replace(/^p/, '')) || 0);
  const design: Design = {
    schemaVersion: 1, version: 1, format: { kind: args.format, w: CANVAS.w, h: CANVAS.h }, theme: args.theme, tokens: draft.tokens, ...fonts,
    pages, claims, motion: null, nextId: Math.max(ids.peek(), ...pageNumbers.map((n) => n + 1)), lockedTokens: [],
  };
  const parsed = DesignSchema.safeParse(design);
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!;
    throw new Error(`converted design is invalid: ${issue.path.join('.')}: ${issue.message}`);
  }
  return { design, lost, roundTrip: trips, overLimit };
}
