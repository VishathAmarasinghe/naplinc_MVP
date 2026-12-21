import {
  CANVAS, FOOTER_NAME, FOOTER_ZONE, MARGIN, MIN_BODY_PX, MIN_CONTRAST, contrastRatio, mix,
  type BrandKit, type CheckItem, type Design, type MeasuredNode, type Page, type PageMeasurement,
} from '@vb/schema';

type Edge = 'left' | 'right' | 'top' | 'bottom';

/** The part's name, or `"<kind> <id>"` when it has none (a measurement carries no tag). */
const nameOf = (n: MeasuredNode) => n.name ?? `${n.kind} ${n.id}`;
const px = (n: number) => Math.round(n);
const isRoot = (n: MeasuredNode) => n.parentId === undefined;

function item(m: PageMeasurement, n: MeasuredNode, check: CheckItem['check'], message: string, measured?: CheckItem['measured']): CheckItem {
  return { check, severity: 'error', pageId: m.pageId, nodeId: n.id, nodeName: nameOf(n), message, ...(measured ? { measured } : {}) };
}

/** The furthest a box sticks out past the rectangle [x0, x1] × [y0, y1], and on which side; null when it fits within 1px. */
function worstEdge(b: MeasuredNode['box'], x0: number, y0: number, x1: number, y1: number): { edge: Edge; by: number } | null {
  const out: { edge: Edge; by: number }[] = [
    { edge: 'left', by: x0 - b.x },
    { edge: 'right', by: b.x + b.w - x1 },
    { edge: 'top', by: y0 - b.y },
    { edge: 'bottom', by: b.y + b.h - y1 },
  ];
  const worst = out.reduce((a, c) => (c.by > a.by ? c : a));
  return px(worst.by) >= 1 ? worst : null;
}

/**
 * The page's own clipping, leaving out an axis where only free or decoration parts stick out: those are placed by hand
 * (and named by their own edge check), so they are not page text cut off.
 */
function rootClip(m: PageMeasurement, root: MeasuredNode): { x: number; y: number } {
  const out = (n: MeasuredNode) => ({
    x: n.box.x < -1 || n.box.x + n.box.w > m.w + 1,
    y: n.box.y < -1 || n.box.y + n.box.h > m.h + 1,
  });
  const others = m.nodes.filter((n) => n !== root);
  const placed = others.filter((n) => n.free || n.decoration).map(out);
  const laidOut = others.filter((n) => !n.free && !n.decoration).map(out);
  const onlyPlaced = (axis: 'x' | 'y') => placed.some((o) => o[axis]) && !laidOut.some((o) => o[axis]);
  return { x: onlyPlaced('x') ? 0 : root.clipped.x, y: onlyPlaced('y') ? 0 : root.clipped.y };
}

/** Boxes past the page edge (decorations may bleed) and text cut off by its frame. */
export function checkOverflow(m: PageMeasurement): CheckItem[] {
  const items: CheckItem[] = [];
  for (const n of m.nodes) {
    if (!n.decoration && !isRoot(n)) {
      const w = worstEdge(n.box, 0, 0, m.w, m.h);
      if (w) items.push(item(m, n, 'overflow', `${nameOf(n)} is ${px(w.by)}px past the ${w.edge} edge`, { px: px(w.by) }));
    }
    if (n.kind === 'image' || n.kind === 'icon' || n.kind === 'spacer') continue; // a crop is on purpose
    const clipped = isRoot(n) ? rootClip(m, n) : n.clipped;
    const cut = Math.max(clipped.x, clipped.y);
    if (px(cut) >= 1 && cut > 1) items.push(item(m, n, 'overflow', `${nameOf(n)} text is cut off by ${px(cut)}px`, { px: px(cut) }));
  }
  return items;
}

/** Touches two or more page edges: a full-bleed picture. */
function fullBleed(n: MeasuredNode, m: PageMeasurement): boolean {
  const b = n.box;
  const edges = [b.x <= 0, b.y <= 0, b.x + b.w >= m.w, b.y + b.h >= m.h].filter(Boolean).length;
  return edges >= 2;
}

/** Named and text parts must sit inside the 64px margins. */
export function checkMargins(m: PageMeasurement, _brand?: BrandKit): CheckItem[] {
  const items: CheckItem[] = [];
  for (const n of m.nodes) {
    if (isRoot(n) || n.decoration || (!n.name && n.kind !== 'text')) continue;
    if (n.kind === 'image' && fullBleed(n, m)) continue;
    const w = worstEdge(n.box, MARGIN, MARGIN, (m.w || CANVAS.w) - MARGIN, (m.h || CANVAS.h) - MARGIN);
    if (w) items.push(item(m, n, 'margin', `${nameOf(n)} is ${px(w.by)}px past the ${w.edge} margin`, { px: px(w.by) }));
  }
  return items;
}

/** Ids of the code-drawn footer (the root's child named "Footer") and everything inside it. */
function footerSubtree(m: PageMeasurement): Set<string> {
  const root = m.nodes.find(isRoot);
  const out = new Set(m.nodes.filter((n) => n.name === FOOTER_NAME && root && n.parentId === root.id).map((n) => n.id));
  for (let grew = true; grew;) {
    grew = false;
    for (const n of m.nodes) if (n.parentId && out.has(n.parentId) && !out.has(n.id)) { out.add(n.id); grew = true; }
  }
  return out;
}

/** Nothing but the footer is drawn in the footer zone (y 1206–1286). Decoration and full-bleed pictures may pass through it. */
export function checkFooterClear(m: PageMeasurement): CheckItem[] {
  const footer = footerSubtree(m);
  const items: CheckItem[] = [];
  for (const n of m.nodes) {
    if (isRoot(n) || n.decoration || footer.has(n.id) || (!n.name && n.kind !== 'text')) continue;
    if (n.kind === 'image' && fullBleed(n, m)) continue;
    const into = Math.min(n.box.y + n.box.h, FOOTER_ZONE.bottom) - Math.max(n.box.y, FOOTER_ZONE.top);
    if (px(into) >= 1 && n.box.h > 0) items.push(item(m, n, 'footerClear', `${nameOf(n)} reaches ${px(into)}px into the footer zone (y ${FOOTER_ZONE.top}–${FOOTER_ZONE.bottom})`, { px: px(into) }));
  }
  return items;
}

const fmt = (n: number) => String(Number(n.toFixed(1)));

/** No text below 22px, except decoration. */
export function checkTextSize(m: PageMeasurement, _brand: BrandKit): CheckItem[] {
  const items: CheckItem[] = [];
  for (const n of m.nodes) {
    if (n.kind !== 'text' || n.decoration) continue;
    const size = n.minFontSizePx ?? n.fontSizePx;
    if (size !== undefined && size < MIN_BODY_PX - 0.05) {
      items.push(item(m, n, 'textSize', `${nameOf(n)} text is ${fmt(size)}px; minimum is ${MIN_BODY_PX}px`, { px: Number(fmt(size)) }));
    }
  }
  return items;
}

const contains = (a: MeasuredNode['box'], b: MeasuredNode['box']) => b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h;

/** Text parts whose boxes cross by more than 4px², neither inside the other. */
export function checkOverlap(m: PageMeasurement): CheckItem[] {
  const texts = m.nodes.filter((n) => n.kind === 'text' && !n.decoration);
  const items: CheckItem[] = [];
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i]!, b = texts[j]!;
      const w = Math.min(a.box.x + a.box.w, b.box.x + b.box.w) - Math.max(a.box.x, b.box.x);
      const h = Math.min(a.box.y + a.box.h, b.box.y + b.box.h) - Math.max(a.box.y, b.box.y);
      if (w <= 0 || h <= 0 || w * h <= 4 || contains(a.box, b.box) || contains(b.box, a.box)) continue;
      items.push(item(m, a, 'overlap', `${nameOf(a)} overlaps ${nameOf(b)} by ${px(w)}×${px(h)}px`, { px: px(Math.min(w, h)) }));
    }
  }
  return items;
}

/** A drawn line (a timeline rail, a connector) that runs through words, with nothing opaque between them. */
export function checkLineThrough(m: PageMeasurement): CheckItem[] {
  return m.nodes.filter((n) => n.lineThrough && !n.decoration).map((n) => item(m, n, 'lineThrough', `${n.lineThrough} runs through the words of ${nameOf(n)}`));
}

/** The page's own colour behind its parts: the solid layers and overlays mixed on white (a page with no background is drawn white), or null over a photo or gradient. */
export function pageColor(design: Design, page: Page): string | null {
  const tok = (c: string) => (c.startsWith('$') ? design.tokens[c.slice(1)] ?? null : c);
  let base: string | null = '#FFFFFF';
  for (const layer of page.background) {
    if (layer.type === 'image' || layer.type === 'gradient') return null;
    if (layer.type === 'solid') base = tok(layer.color);
    if (layer.type === 'overlay' && base) {
      const c = tok(layer.color);
      if (c) base = mix(base, c, layer.opacity);
    }
  }
  return base;
}

export const hasImageLayer = (page: Page) => page.background.some((l) => l.type === 'image');

/** Text colour against the colour behind it; below 4.5:1 is an error. An estimate: over photos it says nothing. */
export function checkContrastEstimate(m: PageMeasurement, design: Design, page: Page): CheckItem[] {
  const behind = pageColor(design, page);
  const items: CheckItem[] = [];
  for (const n of m.nodes) {
    if (n.kind !== 'text' || n.decoration || !n.color) continue;
    const bg = n.bgColor ?? behind;
    if (!bg) continue;
    const ratio = contrastRatio(n.color, bg);
    if (ratio >= MIN_CONTRAST) continue;
    const shown = Math.min(Math.round(ratio * 100) / 100, MIN_CONTRAST - 0.01);
    items.push({ ...item(m, n, 'contrast', `${nameOf(n)} contrast is ${shown}:1; needs ${MIN_CONTRAST}:1`, { ratio: shown }), estimated: true });
  }
  return items;
}

/** Every pure layout check for one page, overflow first. */
export function runLayoutChecks(design: Design, pageId: string, m: PageMeasurement, brand: BrandKit): CheckItem[] {
  const page = design.pages.find((p) => p.id === pageId);
  return [
    ...checkOverflow(m),
    ...checkLineThrough(m),
    ...checkMargins(m, brand),
    ...checkTextSize(m, brand),
    ...checkOverlap(m),
    ...checkFooterClear(m),
    ...(page ? checkContrastEstimate(m, design, page) : []),
  ];
}
