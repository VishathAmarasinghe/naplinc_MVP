// Self-contained: no imports and nothing from module scope, so Playwright can pass it to page.evaluate(measurePage, pageId).
// The types below are erased at build time and match PageMeasurement / MeasuredNode in @vb/schema.

type Box = { x: number; y: number; w: number; h: number };
type MeasuredKind = 'text' | 'element' | 'image' | 'icon' | 'block' | 'blockItem' | 'spacer';
export type DomMeasuredNode = {
  id: string; itemId?: string; name?: string; role?: string; kind: MeasuredKind; box: Box;
  clipped: { x: number; y: number }; fontSizePx?: number; minFontSizePx?: number; fontWeight?: number; color?: string; bgColor?: string | null;
  textLength?: number; lines?: number; lastLineWords?: number; lineThrough?: string; free: boolean; parentId?: string; decoration: boolean;
  bordered?: boolean; inSvg?: boolean; drawn?: 'filled' | 'outline' | 'stroke'; inset?: { top: number; bottom: number };
};
export type DomPageMeasurement = { pageId: string; w: number; h: number; nodes: DomMeasuredNode[]; bareLines?: { id: string; count: number }[]; fontsReady: boolean };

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
    if (el.hasAttribute('data-vb-missing-image') || el.hasAttribute('data-vb-waiting') || el.querySelector(':scope > img, :scope > div:not([data-vb-id]) > img')) return 'image';
    if (el.hasAttribute('data-vb-missing-icon') || (el.querySelector(':scope > svg') && !(el.textContent ?? '').trim())) return 'icon';
    return isTextual(el) ? 'text' : 'element';
  };

  const SHAPES = 'rect,circle,ellipse,path,polygon,polyline,line';
  const seenShare = (el: Element): number => {
    if (win.getComputedStyle(el).visibility === 'hidden') return 0;
    let seen = 1;
    for (let e: Element | null = el; e && e !== pageEl; e = e.parentElement) seen *= Number(win.getComputedStyle(e).opacity || 1);
    return seen;
  };
  /** How an SVG shape is drawn: a filled area, a closed outline, or an open stroke; null when it paints nothing (or only defines something). */
  const drawnAs = (el: Element): 'filled' | 'outline' | 'stroke' | null => {
    if (!el.matches(SHAPES) || el.closest('defs,marker,clipPath') || seenShare(el) < 0.15) return null;
    const cs = win.getComputedStyle(el);
    const tag = el.tagName.toLowerCase();
    if (tag !== 'line' && cs.fill !== 'none' && Number(cs.fillOpacity || 1) >= 0.15 && (toHex(cs.fill)?.alpha ?? 1) >= 0.15) return 'filled';
    if (!cs.stroke || cs.stroke === 'none' || !(parseFloat(cs.strokeWidth) > 0) || Number(cs.strokeOpacity || 1) < 0.15) return null;
    return /^(rect|circle|ellipse|polygon)$/.test(tag) || (tag === 'path' && /z\s*$/i.test(el.getAttribute('d') ?? '')) ? 'outline' : 'stroke';
  };
  const filledShapes = (Array.from(pageEl.querySelectorAll(SHAPES)) as SVGGeometryElement[]).filter((s) => drawnAs(s) === 'filled');
  /** The last filled SVG shape inside `within` that is painted before `el` and lies under its middle: what words over a diagram sit on. */
  const shapeUnder = (el: Element, within: Element): SVGGeometryElement | null => {
    if (!filledShapes.length) return null;
    const r = el.getBoundingClientRect();
    const middle = new DOMPoint(r.left + r.width / 2, r.top + r.height / 2);
    for (let i = filledShapes.length - 1; i >= 0; i--) {
      const s = filledShapes[i]!;
      if (!within.contains(s) || !(s.compareDocumentPosition(el) & 4 /* el follows s */)) continue;
      const at = s.getScreenCTM();
      if (at && s.isPointInFill(middle.matrixTransform(at.inverse()))) return s;
    }
    return null;
  };

  const bgBehind = (el: Element, words = false): string | null => {
    for (let e: Element | null = el; e; e = e.parentElement) {
      const shape = words && e !== el ? shapeUnder(el, e) : null;
      if (shape) {
        const cs = win.getComputedStyle(shape);
        const c = toHex(cs.fill); // a gradient has no single colour
        return c && c.alpha >= 0.999 && Number(cs.fillOpacity || 1) >= 0.999 && seenShare(shape) >= 0.999 ? c.hex : null;
      }
      if (e === pageEl) break;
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
  const nodeOf = new Map<Element, DomMeasuredNode>();
  for (const el of Array.from(pageEl.querySelectorAll<HTMLElement>('[data-vb-id],[data-vb-item]'))) {
    // The other half of a part that stands on the slide beside this one.
    if (el.closest('[data-vb-over]')) continue;
    const cs = win.getComputedStyle(el);
    if (cs.visibility === 'hidden') continue;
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
      // Everything drawn inside a decoration is decoration too: a glow's circle may hang off the page like the glow itself.
      decoration: !!el.closest('[data-role="decoration"]'),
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
      n.bgColor = bgBehind(el, isText);
      n.textLength = (el.innerText ?? el.textContent ?? '').length;
    }
    if (isText) Object.assign(n, lineInfo(el));
    const drawn = kind === 'element' ? drawnAs(el) : null;
    if (drawn) n.drawn = drawn;
    if ((el as Element as SVGElement).ownerSVGElement) n.inSvg = true;
    if (kind === 'element') {
      const sides = ['top', 'right', 'bottom', 'left'];
      const width = (s: string) => parseFloat(cs.getPropertyValue(`border-${s}-width`)) || 0;
      if (sides.some((s) => width(s) >= 1 && cs.getPropertyValue(`border-${s}-style`) !== 'none' && (toHex(cs.getPropertyValue(`border-${s}-color`))?.alpha ?? 0) > 0.05)) n.bordered = true;
      const top = width('top') + (parseFloat(cs.paddingTop) || 0);
      const low = width('bottom') + (parseFloat(cs.paddingBottom) || 0);
      if (top > 0 || low > 0) n.inset = { top: round(top), bottom: round(low) };
    }
    nodes.push(n);
    nodeOf.set(el, n);
  }

  // Drawn lines (timeline rails, connectors, rules): thin painted boxes and straight SVG strokes, in page pixels.
  const THIN = 12, LONG = 40;
  type Line = { el: Element; x0: number; x1: number; y0: number; y1: number };
  const drawn: Line[] = [];
  for (const el of Array.from(pageEl.querySelectorAll<HTMLElement | SVGElement>('*'))) {
    const r = el.getBoundingClientRect();
    let x0 = (r.left - pr.left) / sx, x1 = (r.right - pr.left) / sx, y0 = (r.top - pr.top) / sy, y1 = (r.bottom - pr.top) / sy;
    const thin = (w: number, h: number) => (w <= THIN && h >= LONG) || (h <= THIN && w >= LONG);
    if (!thin(x1 - x0, y1 - y0) || (el.textContent ?? '').trim()) continue;
    const cs = win.getComputedStyle(el);
    if (cs.visibility === 'hidden') continue;
    let seen = 1;
    if (/^(line|path|polyline|rect)$/.test(el.tagName.toLowerCase())) {
      const stroked = cs.stroke && cs.stroke !== 'none';
      if (!stroked && (!cs.fill || cs.fill === 'none')) continue;
      // The box of an SVG shape leaves out its stroke.
      if (stroked) { const half = (parseFloat(cs.strokeWidth) || 1) / 2; x0 -= half; x1 += half; y0 -= half; y1 += half; }
    } else {
      const side = ['Left', 'Right', 'Top', 'Bottom'].some((s) => parseFloat(cs.getPropertyValue(`border-${s.toLowerCase()}-width`)) > 0);
      const bg = toHex(cs.backgroundColor);
      if (!side && (!cs.backgroundImage || cs.backgroundImage === 'none')) seen = bg ? bg.alpha : 0;
    }
    for (let e: Element | null = el; e && e !== pageEl; e = e.parentElement) seen *= Number(win.getComputedStyle(e).opacity || 1);
    if (seen >= 0.15) drawn.push({ el, x0, x1, y0, y1 });
  }
  if (drawn.length) {
    const nameOfLine = (el: Element) => el.closest('[data-name]')?.getAttribute('data-name') ?? 'A line';
    /** Something opaque between the words and the line: a chip or panel the text sits on. */
    const covered = (text: Element, line: Element) => {
      for (let e: Element | null = text; e && !e.contains(line); e = e.parentElement) {
        const cs = win.getComputedStyle(e);
        if ((cs.backgroundImage && cs.backgroundImage !== 'none') || (toHex(cs.backgroundColor)?.alpha ?? 0) >= 0.9) return true;
      }
      // A diagram's node: the line ends under the filled shape the words sit on.
      const shape = shapeUnder(text, pageEl);
      if (shape && shape !== line && line.compareDocumentPosition(shape) & 4 && Number(win.getComputedStyle(shape).fillOpacity || 1) * seenShare(shape) >= 0.9) return true;
      return false;
    };
    const walker = d.createTreeWalker(pageEl, 4 /* NodeFilter.SHOW_TEXT */);
    const range = d.createRange();
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      const el = t.parentElement;
      if (!el || !(t.textContent ?? '').trim() || el.closest('svg')) continue;
      const owner = el.closest('[data-vb-id],[data-vb-item]');
      const n = owner && nodeOf.get(owner);
      if (!n || n.lineThrough || el.closest('[data-role="decoration"]')) continue;
      range.selectNodeContents(t);
      for (const rc of Array.from(range.getClientRects())) {
        const left = (rc.left - pr.left) / sx, right = (rc.right - pr.left) / sx;
        // The middle half of the line of text, where the letters are: a rule under it or between lines does not count.
        const top = (rc.top - pr.top) / sy + rc.height / sy / 4, low = (rc.bottom - pr.top) / sy - rc.height / sy / 4;
        const hit = drawn.find((l) => {
          if (l.y1 - l.y0 > l.x1 - l.x0) {
            if (l.x0 <= left + 3 || l.x1 >= right - 3 || Math.min(low, l.y1) - Math.max(top, l.y0) < (low - top) / 2) return false;
          } else {
            const mid = (l.y0 + l.y1) / 2;
            // A line about as long as the words is a strikethrough: drawn on purpose.
            if (mid < top || mid > low || Math.min(right, l.x1) - Math.max(left, l.x0) < 20 || l.x1 - l.x0 <= 1.5 * (right - left)) return false;
          }
          return !covered(el, l.el);
        });
        if (hit) { n.lineThrough = nameOfLine(hit.el); break; }
      }
    }
  }
  // Bars or strokes drawn in place of writing: two or more level strokes under each other from the same left edge, as long as
  // a line of words, with nothing written or drawn between them. Not a rule across the page or the grid of a chart (WIDE).
  const BARE = { min: 40, wide: 0.6 * pageEl.offsetWidth, thick: 16, edge: 10, near: 12, far: 150 };
  type Box = { x0: number; x1: number; y0: number; y1: number };
  const boxOf = (r: { left: number; right: number; top: number; bottom: number }): Box => ({ x0: (r.left - pr.left) / sx, x1: (r.right - pr.left) / sx, y0: (r.top - pr.top) / sy, y1: (r.bottom - pr.top) / sy });
  const strokes: (Box & { el: Element })[] = [];
  const solid: Box[] = [];
  /** The straight pieces of a path, each from its start to its end; a curve only moves the pen. */
  const pieces = (dAttr: string): [number, number, number, number][] => {
    const out: [number, number, number, number][] = [];
    const size: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7 };
    let x = 0, y = 0, x0 = 0, y0 = 0;
    for (const [, c, rest] of dAttr.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
      const up = c!.toUpperCase(), rel = c !== up;
      if (up === 'Z') { x = x0; y = y0; continue; }
      const v = (rest!.match(/-?(?:\d*\.\d+|\d+\.?)/g) ?? []).map(Number);
      const n = size[up];
      if (!n) return [];
      for (let i = 0; i + n <= v.length; i += n) {
        const nx = up === 'V' ? x : (rel ? x : 0) + (up === 'H' ? v[i]! : v[i + n - 2]!);
        const ny = up === 'H' ? y : (rel ? y : 0) + v[i + n - 1]!;
        if (up === 'M' && i === 0) { x0 = nx; y0 = ny; } else if ('MLHV'.includes(up)) out.push([x, y, nx, ny]);
        x = nx; y = ny;
      }
    }
    return out;
  };
  const addStroke = (el: Element, b: Box) => { if (b.x1 - b.x0 >= BARE.min && b.x1 - b.x0 <= BARE.wide && b.y1 - b.y0 <= BARE.thick) strokes.push({ ...b, el }); };
  for (const el of Array.from(pageEl.querySelectorAll<HTMLElement | SVGElement>('*'))) {
    if (el.closest('defs,marker,clipPath,mask,pattern,[data-icon],[data-vb-missing-icon]')) continue;
    const tag = el.tagName.toLowerCase();
    if (el.matches(SHAPES)) {
      const how = drawnAs(el);
      if (!how) continue;
      const g = el as Element as SVGGeometryElement;
      const own = boxOf(el.getBoundingClientRect());
      const at = g.getScreenCTM();
      const line = tag === 'path' ? pieces(el.getAttribute('d') ?? '')
        : tag === 'line' ? [['x1', 'y1', 'x2', 'y2'].map((a) => Number(el.getAttribute(a) ?? 0)) as [number, number, number, number]] : [];
      // An arrow or a dashed route joins two things; writing has no tip.
      const cs = win.getComputedStyle(el);
      const route = cs.markerEnd !== 'none' || cs.markerStart !== 'none' || (!!cs.strokeDasharray && cs.strokeDasharray !== 'none');
      // Level strokes enclose nothing: they are lines, also when nobody wrote fill="none".
      const level = line.length > 0 && line.every(([, ay, , by]) => ay === by) && !/[zcsqta]/i.test(el.getAttribute('d') ?? '');
      const stroked = !!cs.stroke && cs.stroke !== 'none' && parseFloat(cs.strokeWidth) > 0;
      if (route && line.length) continue;
      if ((how === 'stroke' || (level && stroked)) && at && line.length) {
        const half = ((parseFloat(cs.strokeWidth) || 1) * Math.abs(at.d)) / 2;
        const ends = line.map(([ax, ay, bx, by]) => [new DOMPoint(ax, ay).matrixTransform(at), new DOMPoint(bx, by).matrixTransform(at)] as const);
        for (const [a, b] of ends) {
          if (Math.abs(a.y - b.y) <= 1) addStroke(el, boxOf({ left: Math.min(a.x, b.x), right: Math.max(a.x, b.x), top: a.y - half, bottom: a.y + half }));
        }
        if (ends.some(([a, b]) => Math.abs(a.y - b.y) > 1)) solid.push(own);
      } else if (how === 'filled' && own.y1 - own.y0 <= BARE.thick) addStroke(el, own);
      else solid.push(own);
    } else if (tag === 'img' || tag === 'image') solid.push(boxOf(el.getBoundingClientRect()));
    else if (!(el as Element as SVGElement).ownerSVGElement && tag !== 'svg' && !(el.textContent ?? '').trim() && !el.children.length) {
      const cs = win.getComputedStyle(el);
      const b = boxOf(el.getBoundingClientRect());
      const painted = (cs.backgroundImage && cs.backgroundImage !== 'none') || (toHex(cs.backgroundColor)?.alpha ?? 0) >= 0.15 || parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.borderBottomWidth) > 0;
      if (painted && seenShare(el) >= 0.15) { if (b.y1 - b.y0 <= BARE.thick) addStroke(el, b); else solid.push(b); }
    }
  }
  for (const el of Array.from(pageEl.querySelectorAll('[data-icon],[data-vb-missing-icon]'))) solid.push(boxOf(el.getBoundingClientRect()));
  if (strokes.length > 1) {
    const written: Box[] = [];
    const texts = d.createTreeWalker(pageEl, 4 /* NodeFilter.SHOW_TEXT */);
    const span = d.createRange();
    for (let t = texts.nextNode(); t; t = texts.nextNode()) {
      const el = t.parentElement;
      if (!el || !(t.textContent ?? '').trim() || el.closest('style,defs')) continue;
      if (el.closest('svg')) { written.push(boxOf(el.getBoundingClientRect())); continue; }
      span.selectNodeContents(t);
      for (const r of Array.from(span.getClientRects())) written.push(boxOf(r));
    }
    strokes.sort((a, b) => a.y0 - b.y0);
    const bare = new Set<(typeof strokes)[number]>();
    for (let i = 0; i < strokes.length; i++) {
      for (let j = i + 1; j < strokes.length; j++) {
        const a = strokes[i]!, b = strokes[j]!;
        const gap = b.y0 - a.y1;
        if (gap > BARE.far) break;
        if (gap < BARE.near || Math.abs(a.x0 - b.x0) > BARE.edge) continue;
        const left = Math.min(a.x0, b.x0), right = Math.max(a.x1, b.x1);
        const between = (x: Box) => Math.min(x.x1, right) - Math.max(x.x0, left) > 8 && Math.min(x.y1, b.y0) - Math.max(x.y0, a.y1) > Math.min(gap, x.y1 - x.y0) / 2;
        // A panel behind both lines is no content between them; something narrower that stands between or across them is.
        if (written.some(between) || solid.some((x) => (x.x0 + x.x1) / 2 > left && (x.x0 + x.x1) / 2 < right && x.x1 - x.x0 < right - left && between(x))) continue;
        bare.add(a); bare.add(b);
      }
    }
    const groups = new Map<string, number>();
    for (const x of bare) {
      const id = x.el.closest('[data-vb-id]')?.getAttribute('data-vb-id');
      if (id) groups.set(id, (groups.get(id) ?? 0) + 1);
    }
    if (groups.size) return { pageId, w: pageEl.offsetWidth, h: pageEl.offsetHeight, nodes, bareLines: [...groups].map(([id, count]) => ({ id, count })), fontsReady: d.fonts ? d.fonts.status === 'loaded' : true };
  }
  return { pageId, w: pageEl.offsetWidth, h: pageEl.offsetHeight, nodes, fontsReady: d.fonts ? d.fonts.status === 'loaded' : true };
}
