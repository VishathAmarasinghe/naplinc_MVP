import { arrangeFooter, FOOTER_NOTE_NAME, footerOf, footerParts, footerText, type BrandKit, type ElementNode, type Fact, type Source } from '@vb/schema';
import type { IdGen } from './ids.ts';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 'Source: <publisher or title>, <Mon YYYY>' for the linked sources of the facts the design uses; null when none. */
export function sourceLabel(sources: Source[], usedFactIds: string[], facts: Fact[]): string | null {
  const ids = new Set(facts.filter((f) => usedFactIds.includes(f.id)).map((f) => f.sourceId));
  const labels: string[] = [];
  for (const s of sources) {
    if (!ids.has(s.id) || s.kind !== 'link') continue;
    const who = s.publisher ?? s.title;
    if (!who) continue;
    const d = s.publishedAt ? new Date(s.publishedAt) : null;
    const when = d && !Number.isNaN(d.getTime()) ? `, ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}` : '';
    const label = `${who}${when}`;
    if (!labels.includes(label)) labels.push(label);
  }
  return labels.length ? `Source: ${labels.join('; ')}` : null;
}

/**
 * Add (or refresh) the footer at the foot of the page: brand name on the left; on the right the page's footerNote, else
 * the source line; with both, the source is a line above the row (inside the footer zone). Idempotent; returns a new root.
 */
export function ensureFooter(root: ElementNode, args: { brand: BrandKit; sourceLabel: string | null; footerNote?: string | null; ids: IdGen }): ElementNode {
  const { brand } = args;
  const old = footerOf(root);
  const was = footerParts(old);
  const size = `${brand.typeScale.caption}px`;
  const brandNode: ElementNode | undefined = brand.footer.showBrand
    ? { id: was.brand?.id ?? args.ids.next('n'), tag: 'p', role: 'brand', name: 'Brand', style: { 'font-size': size, 'font-weight': '700', color: '$ink' }, runs: [{ text: brand.name }] }
    : undefined;
  const like: ElementNode = { id: 'x', tag: 'p', style: { 'font-size': size } };
  const note = args.footerNote ? footerText(was.note?.id ?? args.ids.next('n'), FOOTER_NOTE_NAME, 'caption', args.footerNote, like) : undefined;
  const source = brand.footer.showSource && args.sourceLabel ? footerText(was.source?.id ?? args.ids.next('n'), 'Source', 'source', args.sourceLabel, like) : undefined;
  const rest = (root.children ?? []).filter((n) => n !== old);
  const footer = arrangeFooter(old?.id ?? args.ids.next('n'), { brand: brandNode, note, source });
  return { ...root, children: footer ? [...rest, footer] : rest };
}
