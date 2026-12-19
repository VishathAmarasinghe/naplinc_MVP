import type { BrandKit, ElementNode, Fact, Node, Source } from '@vb/schema';
import type { IdGen } from './ids.ts';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FOOTER_BOTTOM = 48;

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

const named = (root: ElementNode, name: string) => (root.children ?? []).find((n) => n.name === name) as ElementNode | undefined;

/** Add (or refresh) the footer row at the foot of the page: brand name and source line. Idempotent; returns a new root. */
export function ensureFooter(root: ElementNode, args: { brand: BrandKit; sourceLabel: string | null; ids: IdGen }): ElementNode {
  const { brand } = args;
  const old = named(root, 'Footer');
  const oldKid = (name: string) => (old?.children ?? []).find((n) => n.name === name);
  const size = `${brand.typeScale.caption}px`;
  const kids: Node[] = [];
  if (brand.footer.showBrand) {
    kids.push({ id: oldKid('Brand')?.id ?? args.ids.next('n'), tag: 'p', role: 'brand', name: 'Brand', style: { 'font-size': size, 'font-weight': '700', color: '$ink' }, runs: [{ text: brand.name }] });
  }
  if (brand.footer.showSource && args.sourceLabel) {
    kids.push({ id: oldKid('Source')?.id ?? args.ids.next('n'), tag: 'p', role: 'source', name: 'Source', style: { 'font-size': size, color: '$ink-muted', 'margin-left': 'auto', 'text-align': 'right' }, runs: [{ text: args.sourceLabel }] });
  }
  const rest = (root.children ?? []).filter((n) => n !== old);
  if (!kids.length) return { ...root, children: rest };
  const m = `${brand.spacing.margin}px`;
  const footer: ElementNode = {
    id: old?.id ?? args.ids.next('n'), tag: 'div', name: 'Footer', role: 'group',
    style: { position: 'absolute', left: m, right: m, bottom: `${FOOTER_BOTTOM}px`, display: 'flex', 'align-items': 'center', gap: '24px' },
    children: kids,
  };
  return { ...root, children: [...rest, footer] };
}
