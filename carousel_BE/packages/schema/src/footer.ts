import { MARGIN, MIN_BODY_PX } from './constants.ts';
import type { ElementNode, Node, Page } from './design.ts';
import { walkNodes } from './design.ts';

/**
 * The footer is drawn by code in the zone below the usable area (y 1206–1286): the brand on the left, the page's
 * footerNote (else the source label) on the right; with both a note and a source, the source is a line above the row.
 * It is a direct child of the page root named "Footer"; the chat agent may not edit it (SYSTEM-CHANGES §5).
 */
export const FOOTER_NAME = 'Footer';
export const FOOTER_NOTE_NAME = 'Footer note';
export const FOOTER_MANAGED = 'footer is managed by code; set footerNote instead';

/** The page root's footer group, if any. */
export function footerOf(root: ElementNode): ElementNode | undefined {
  return (root.children ?? []).find((n) => n.name === FOOTER_NAME && (n.type === undefined || n.type === 'element')) as ElementNode | undefined;
}

/** Ids of the footer group and everything in it, on one page. */
export function footerIds(page: Page): Set<string> {
  const f = footerOf(page.root);
  return new Set(f ? [...walkNodes(f)].map((n) => n.id) : []);
}

export type FooterParts = { brand?: ElementNode; note?: ElementNode; source?: ElementNode };

const textStyle = (from: ElementNode | undefined) => ({ 'font-size': from?.style?.['font-size'] ?? `${MIN_BODY_PX}px`, 'line-height': '1.3' });

/** A text node for the footer's right side or source line, sized like its neighbours. */
export function footerText(id: string, name: string, role: 'caption' | 'source', text: string, like?: ElementNode): ElementNode {
  return { id, tag: 'p', role, name, style: { ...textStyle(like), color: '$ink-muted' }, runs: [{ text }] };
}

/**
 * Lay out the footer's parts (keeping their ids and text): brand left; note right; source right when there is no note,
 * else a full-width line above the row. Returns null when there is nothing to show.
 */
export function arrangeFooter(id: string, parts: FooterParts): ElementNode | null {
  const kids: Node[] = [];
  const { brand, note, source } = parts;
  const right = { 'margin-left': 'auto', 'text-align': 'right' };
  if (brand) kids.push({ ...brand, style: { ...brand.style, ...textStyle(brand) } });
  if (note) kids.push({ ...note, style: { ...note.style, ...textStyle(note), ...right } });
  if (source) {
    const style: Record<string, string> = { ...source.style, ...textStyle(source) };
    delete style['margin-left']; delete style.order; delete style.width; delete style['text-align'];
    kids.push({ ...source, style: note ? { ...style, width: '100%', order: '-1' } : { ...style, ...right } });
  }
  if (!kids.length) return null;
  const m = `${MARGIN}px`;
  return {
    id, tag: 'div', name: FOOTER_NAME, role: 'group',
    style: { position: 'absolute', left: m, right: m, bottom: m, display: 'flex', 'flex-wrap': 'wrap', 'align-items': 'center', 'column-gap': '24px', 'row-gap': '8px' },
    children: kids,
  };
}

/** The footer's parts found by role and name. */
export function footerParts(footer: ElementNode | undefined): FooterParts {
  const kids = (footer?.children ?? []) as ElementNode[];
  return {
    brand: kids.find((n) => n.role === 'brand'),
    note: kids.find((n) => n.name === FOOTER_NOTE_NAME),
    source: kids.find((n) => n.role === 'source'),
  };
}
