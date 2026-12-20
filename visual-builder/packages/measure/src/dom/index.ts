// Self-contained: no imports and nothing from module scope, so Playwright can pass it to page.evaluate(measurePage, pageId).
// The types below are erased at build time and match PageMeasurement / MeasuredNode in @vb/schema.

type Box = { x: number; y: number; w: number; h: number };
type MeasuredKind = 'text' | 'element' | 'image' | 'icon' | 'block' | 'blockItem' | 'spacer';
export type DomMeasuredNode = {
  id: string; itemId?: string; name?: string; role?: string; kind: MeasuredKind; box: Box;
  clipped: { x: number; y: number }; fontSizePx?: number; minFontSizePx?: number; fontWeight?: number; color?: string; bgColor?: string | null;
  textLength?: number; lines?: number; lastLineWords?: number; free: boolean; parentId?: string; decoration: boolean;
};
export type DomPageMeasurement = { pageId: string; w: number; h: number; nodes: DomMeasuredNode[]; fontsReady: boolean };

/**
 * Measures every `[data-vb-id]` and `[data-vb-item]` inside `[data-vb-page="<pageId>"]`: boxes relative to the page,
 * clipped content, font sizes, colours and text length. Computed styles come from the document's own window.
 */
export function measurePage(pageId: string, doc?: Document): DomPageMeasurement {
  const d = doc ?? document;
  const win = d.defaultView!;
  const pageEl = d.querySelector(`[data-vb-page="${CSS.escape(pageId)}"]`) as HTMLElement | null;
  if (!pageEl) return { pageId, w: 0, h: 0, nodes: [], fontsReady: d.fonts ? d.fonts.status === 'loaded' : true };
  const pr = pageEl.getBoundingClientRect();
  // The page may be drawn scaled (thumbnails); boxes are in page pixels.
  const sx = pr.width / (pageEl.offsetWidth || pr.width || 1);
  const sy = pr.height / (pageEl.offsetHeight || pr.height || 1);
  const round = (n: number) => Math.round(n * 10) / 10;

  const toHex = (css: string): { hex: string; alpha: number } | null => {
    const m = css.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)/);
    if (!m) return null;
    const h = (v: string) => Math.max(0, Math.min(255, Math.round(Number(v)))).toString(16).padStart(2, '0').toUpperCase();
    const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? Number(m[4].slice(0, -1)) / 100 : Number(m[4]);
    return { hex: `#${h(m[1]!)}${h(m[2]!)}${h(m[3]!)}`, alpha: a };
  };

  const INLINE = new Set(['SPAN', 'BR', 'B', 'STRONG', 'I', 'EM', 'MARK', 'U', 'S', 'SUB', 'SUP', 'SMALL', 'A']);
  const isTextual = (el: Element) => {
    if (!(el.textContent ?? '').trim()) return false;
    for (const c of Array.from(el.children)) {
      if (!INLINE.has(c.tagName.toUpperCase()) || c.hasAttribute('data-vb-id')) return false;
      if (c.querySelector('svg,img,[data-vb-id]')) return false;
    }
    return true;
  };

  const kindOf = (el: HTMLElement): MeasuredKind => {
    if (el.hasAttribute('data-vb-item') && !el.hasAttribute('data-vb-id')) return 'blockItem';
    if (el.hasAttribute('data-block')) return 'block';
    if (el.hasAttribute('data-vb-spacer')) return 'spacer';
    if (el.hasAttribute('data-vb-missing-image') || el.querySelector(':scope > img')) return 'image';
    if (el.hasAttribute('data-vb-missing-icon') || (el.querySelector(':scope > svg') && !(el.textContent ?? '').trim())) return 'icon';
    return isTextual(el) ? 'text' : 'element';
  };

  const bgBehind = (el: Element): string | null => {
    for (let e: Element | null = el; e && e !== pageEl; e = e.parentElement) {
      const cs = win.getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;
      const c = toHex(cs.backgroundColor);
      if (c && c.alpha >= 0.999) return c.hex;
    }
    return null;
  };

  const minFont = (el: Element, own: number): number => {
    let min = own;
    const walker = d.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      if (!(t.textContent ?? '').trim() || !t.parentElement) continue;
      const size = parseFloat(win.getComputedStyle(t.parentElement).fontSize);
      if (Number.isFinite(size) && size < min) min = size;
    }
    return min;
  };

  /** Rendered lines of a text part, and how many words sit on the last one (words grouped by their line's top). */
  const lineInfo = (el: Element): { lines: number; lastLineWords: number } => {
    const tops: number[] = [];
    const counts: number[] = [];
    const walker = d.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */);
    const range = d.createRange();
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      const text = t.textContent ?? '';
      for (const w of text.matchAll(/\S+/g)) {
        range.setStart(t, w.index!);
        range.setEnd(t, w.index! + w[0].length);
        const rects = Array.from(range.getClientRects()).filter((rc) => rc.width > 0);
        if (!rects.length) continue;
        const top = rects[rects.length - 1]!.top;
        const tol = rects[rects.length - 1]!.height / 2;
        const i = tops.findIndex((y) => Math.abs(y - top) < tol);
        if (i === -1) { tops.push(top); counts.push(1); } else counts[i]! += 1;
      }
    }
    if (!tops.length) return { lines: 0, lastLineWords: 0 };
    const last = tops.indexOf(Math.max(...tops));
    return { lines: tops.length, lastLineWords: counts[last]! };
  };

  /**
   * How far the content really reaches below a box that does not hide its overflow. scrollHeight also counts the empty
   * room under the letters of a tightly set line (line-height 1.02 in a box made for exactly those lines), which hides
   * nothing: lines count by their line box here.
   */
  const spillBelow = (el: HTMLElement): number => {
    let low = -Infinity;
    for (const c of Array.from(el.querySelectorAll('*'))) {
      const display = win.getComputedStyle(c).display;
      if (display !== 'inline' && display !== 'none' && display !== 'contents') low = Math.max(low, c.getBoundingClientRect().bottom);
    }
    const walker = d.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */);
    const range = d.createRange();
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      if (!(t.textContent ?? '').trim() || !t.parentElement) continue;
      const lineHeight = parseFloat(win.getComputedStyle(t.parentElement).lineHeight) * sy;
      range.selectNodeContents(t);
      for (const rc of Array.from(range.getClientRects())) {
        low = Math.max(low, rc.bottom - (Number.isFinite(lineHeight) ? Math.max(0, (rc.height - lineHeight) / 2) : 0));
      }
    }
    return Math.max(0, (low - el.getBoundingClientRect().bottom) / sy);
  };

  const rootEl = pageEl.querySelector('[data-vb-id]');
  const nodes: DomMeasuredNode[] = [];
  for (const el of Array.from(pageEl.querySelectorAll<HTMLElement>('[data-vb-id],[data-vb-item]'))) {
    const cs = win.getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const kind = kindOf(el);
    const id = el.getAttribute('data-vb-id') ?? el.closest('[data-vb-id]')!.getAttribute('data-vb-id')!;
    const parent = (kind === 'blockItem' ? el.closest('[data-vb-id]') : el.parentElement?.closest('[data-vb-id]')) as HTMLElement | null;

    let cx = 0, cy = 0;
    const hidesOverflow = cs.overflow !== 'visible' || cs.overflowX !== 'visible' || cs.overflowY !== 'visible';
    const fixedHeight = cs.height.endsWith('px') && el.style.height !== '' && el.style.height !== 'auto';
    if ((hidesOverflow || fixedHeight) && kind !== 'image' && kind !== 'icon') {
      cx = Math.max(0, el.scrollWidth - el.clientWidth);
      cy = Math.max(0, el.scrollHeight - el.clientHeight);
      if (cy > 0 && !hidesOverflow) cy = Math.min(cy, spillBelow(el));
    }

    const size = parseFloat(cs.fontSize);
    const color = toHex(cs.color);
    const isText = kind === 'text';
    const n: DomMeasuredNode = {
      id,
      kind,
      box: { x: round((r.left - pr.left) / sx), y: round((r.top - pr.top) / sy), w: round(r.width / sx), h: round(r.height / sy) },
      clipped: { x: round(cx), y: round(cy) },
      free: el !== rootEl && cs.position === 'absolute' && kind !== 'blockItem',
      decoration: el.getAttribute('data-role') === 'decoration',
    };
    if (kind === 'blockItem') n.itemId = el.getAttribute('data-vb-item')!;
    const name = kind === 'blockItem' ? null : el.getAttribute('data-name');
    if (name) n.name = name;
    const role = kind === 'blockItem' ? null : el.getAttribute('data-role');
    if (role) n.role = role;
    if (parent && el !== rootEl) n.parentId = parent.getAttribute('data-vb-id')!;
    if (isText || kind === 'element' || kind === 'block' || kind === 'blockItem') {
      if (Number.isFinite(size)) {
        n.fontSizePx = round(size);
        n.minFontSizePx = round(minFont(el, size));
      }
      const weight = parseInt(cs.fontWeight, 10);
      if (Number.isFinite(weight)) n.fontWeight = weight;
      if (color) n.color = color.hex;
      n.bgColor = bgBehind(el);
      n.textLength = (el.innerText ?? el.textContent ?? '').length;
    }
    if (isText) Object.assign(n, lineInfo(el));
    nodes.push(n);
  }
  return { pageId, w: pageEl.offsetWidth, h: pageEl.offsetHeight, nodes, fontsReady: d.fonts ? d.fonts.status === 'loaded' : true };
}
