import { isPageNumber } from '@vb/ops';
import { FOOTER_NAME, type BrandPartKind, type Design, type Node } from '@vb/schema';

/** A text of the design as the claim check sees it. */
export type ClaimText = {
  partId: string; pageId: string; name: string; role?: string; text: string;
  /** Facts the text is marked with (data-fact). */
  factIds: string[];
  /** A smart block: its data cannot carry fact marks, so its numbers are held to every approved fact. */
  block: boolean;
};

const norm = (t: string) => t.replace(/\s+/g, ' ').trim();
/** Block data fields that are not words on the page. */
const NOT_WORDS = new Set(['id', 'icon', 'image', 'asset', 'color', 'design', 'palette', 'unit']);

/** The words and numbers a block shows, one piece per field: "38%", "Manual: 12h". */
export function blockPieces(data: unknown, unit = ''): string[] {
  if (Array.isArray(data)) return data.flatMap((x) => blockPieces(x, unit));
  if (!data || typeof data !== 'object') return [];
  const o = data as Record<string, unknown>;
  const own = typeof o.unit === 'string' ? o.unit : unit;
  if (typeof o.value === 'number') return [`${typeof o.label === 'string' ? `${o.label}: ` : ''}${o.value}${own}`];
  return Object.entries(o).flatMap(([k, v]) => {
    if (NOT_WORDS.has(k)) return [];
    if (typeof v === 'string') return v.trim() ? [v] : [];
    if (typeof v === 'number') return [k === 'percent' ? `${v}%` : String(v)];
    return blockPieces(v, own);
  });
}

/** The part id of a page's footer note, which is text the agent writes though code draws it. */
export const footerNoteId = (pageId: string) => `${pageId}:footerNote`;

/** A figure that says something about a subject: such words are looked at, also in a line that was marked as the brand. */
const STATES = /\d\s*(?:%|x\b|×|k\b|m\b|million|billion)/i;
/** Whose carousel it is, "Swipe", and the number of the slide state nothing. */
function signsOnly(brand: BrandPartKind | undefined, text: string, at: { index: number; total: number }): boolean {
  return brand === 'page' ? isPageNumber(text, at) : !!brand && brand !== 'replaced' && text.length <= 110 && !STATES.test(text);
}

/**
 * Every text written on the design, in page order: text parts, smart blocks and footer notes. The rest of the footer
 * (brand, source line) is made by code from the brand kit and the sources, so it is left out.
 */
export function claimTexts(design: Design): ClaimText[] {
  const facts = new Map<string, string[]>();
  for (const c of design.claims) if (c.factIds.length) facts.set(c.nodeId, [...new Set([...(facts.get(c.nodeId) ?? []), ...c.factIds])]);
  const out: ClaimText[] = [];
  for (const [index, page] of design.pages.entries()) {
    const add = (n: Node, text: string, block: boolean) => {
      if (!text) return;
      out.push({ partId: n.id, pageId: page.id, name: n.name ?? (block ? 'Smart block' : 'Text'), ...(n.role ? { role: n.role } : {}), text, factIds: facts.get(n.id) ?? [], block });
    };
    const walk = (n: Node, around?: BrandPartKind) => {
      const brand = n.brand ?? around;
      if (n.name === FOOTER_NAME || n.role === 'brand' || n.hidden) return;
      if ('runs' in n && Array.isArray(n.runs)) {
        const text = norm(n.runs.map((r) => r.text).join(''));
        if (!signsOnly(brand, text, { index, total: design.pages.length })) add(n, text, false);
      }
      if ('type' in n && n.type === 'block') add(n, norm(blockPieces(n.data).join(' · ')), true);
      if ('children' in n && Array.isArray(n.children)) (n.children as Node[]).forEach((x) => walk(x, brand));
    };
    walk(page.root);
    if (page.footerNote) out.push({ partId: footerNoteId(page.id), pageId: page.id, name: 'Footer note', text: norm(page.footerNote), factIds: [], block: false });
  }
  return out;
}

/** Equal for two designs whose words and fact marks are the same: the check runs again only when this changed. */
export const claimsKey = (d: Design): string => JSON.stringify(claimTexts(d).map((t) => [t.text, t.factIds]).sort());
