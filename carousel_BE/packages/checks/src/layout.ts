import {
  CANVAS, FOOTER_NAME, FOOTER_ZONE, MARGIN, MIN_BODY_PX, MIN_CONTRAST, contrastRatio, mix, pageTokens, rgbToHex,
  type BrandKit, type CheckItem, type Design, type Hex, type MeasuredNode, type Page, type PageMeasurement,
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

/**
 * Nothing but the footer is drawn in the footer zone (y 1206–1286). Decoration and full-bleed pictures may pass through
 * it. The zone is kept for a footer code draws: a page without one (the design agent's, which draws its own) has none.
 */
export function checkFooterClear(m: PageMeasurement): CheckItem[] {
  const footer = footerSubtree(m);
  if (!footer.size) return [];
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
  const tok = (c: string) => (c.startsWith('$') ? pageTokens(design, page)[c.slice(1)] ?? null : c);
  let base: string | null = '#FFFFFF';
  for (const layer of page.background) {
    if (layer.off) continue;
    if (layer.type === 'image' || layer.type === 'gradient') return null;
    if (layer.type === 'solid') { const c = tok(layer.color); base = c && base && layer.opacity !== undefined ? mix(base as Hex, c as Hex, layer.opacity) : c; }
    if (layer.type === 'overlay' && base) {
      const c = tok(layer.color);
      if (c) base = mix(base, c, layer.opacity);
    }
  }
  return base;
}

export const hasImageLayer = (page: Page) => page.background.some((l) => l.type === 'image' && !l.off);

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

/** Whether the page shows a picture, as a background layer or as a part. */
export const hasPicture = (page: Page, m: PageMeasurement) => hasImageLayer(page) || m.nodes.some((n) => n.kind === 'image');

export type Pixels = { data: Uint8Array; width: number; height: number };
/** One page three ways: as it is, with the words hidden, and with only the words, black on white. */
export type PictureShots = { full: Pixels; noText: Pixels; onlyText: Pixels };

/**
 * Words on a picture (vb4 P3.3), which the estimate above says nothing about, read from the pixels of the letters
 * themselves. A text is looked at in squares about one letter wide, so one lost word is found in a long headline and
 * grain is not: a square is lost when most of its letter pixels are hidden under the picture, or too close in colour to
 * what is behind them. Two lost squares are an error. Text on a fill of its own can only be hidden.
 */
export function checkWordsOnPicture(m: PageMeasurement, { full, noText, onlyText }: PictureShots): CheckItem[] {
  const items: CheckItem[] = [];
  const pictures = m.nodes.filter((n) => n.kind === 'image');
  const { width, height } = full;
  const ratios = new Map<string, number>();
  // Colours in steps of 8: close enough for a ratio, and each pair is worked out once.
  const ratioAt = (color: string, i: number) => {
    const d = noText.data;
    const hex = rgbToHex({ r: d[i]! & 0xf8, g: d[i + 1]! & 0xf8, b: d[i + 2]! & 0xf8 });
    const key = color + hex;
    let r = ratios.get(key);
    if (r === undefined) ratios.set(key, r = contrastRatio(color, hex));
    return r;
  };
  const unpainted = (i: number) => [0, 1, 2].every((c) => Math.abs(full.data[i + c]! - noText.data[i + c]!) <= 8);
  for (const n of m.nodes) {
    if (n.kind !== 'text' || !n.color) continue;
    const x0 = Math.max(0, Math.round(n.box.x)), x1 = Math.min(width, Math.round(n.box.x + n.box.w));
    const y0 = Math.max(0, Math.round(n.box.y)), y1 = Math.min(height, Math.round(n.box.y + n.box.h));
    const side = Math.max(16, Math.round((n.fontSizePx ?? 32) / 2));
    let squares = 0, hidden = 0, faint = 0;
    for (let sy = y0; sy < y1; sy += side) {
      for (let sx = x0; sx < x1; sx += side) {
        let ink = 0, under = 0, close = 0;
        for (let y = sy; y < Math.min(sy + side, y1); y++) {
          for (let x = sx; x < Math.min(sx + side, x1); x++) {
            const i = (y * width + x) * 4;
            if (onlyText.data[i]! > 64) continue;
            ink++;
            const ratio = ratioAt(n.color, i);
            // Words in nearly the colour behind them also leave the pixel unchanged; that is faint, not hidden.
            if (ratio >= 1.5 && unpainted(i)) under++;
            else if (!n.bgColor && ratio < MIN_CONTRAST) close++;
          }
        }
        if (ink < side * side * 0.05) continue;
        squares++;
        if (under > ink / 2) hidden++;
        else if (close > ink / 2) faint++;
      }
    }
    const over = pictures.find((p) => p.box.x < n.box.x + n.box.w && p.box.x + p.box.w > n.box.x && p.box.y < n.box.y + n.box.h && p.box.y + p.box.h > n.box.y);
    const picture = over ? nameOf(over) : 'the picture';
    const share = (k: number) => Math.max(1, Math.round((k / squares) * 100));
    if (hidden >= 2) items.push(item(m, n, 'overlap', `${picture} covers ${share(hidden)}% of the words of ${nameOf(n)}. Move one of them so they no longer cross`, { percent: share(hidden) }));
    else if (faint >= 2) items.push(item(m, n, 'contrast', `${share(faint)}% of the words of ${nameOf(n)} are hard to read over ${picture}: too close in colour to what is behind them. Move them to a calm part of the picture or off it, or put a solid panel behind them`, { percent: share(faint) }));
  }
  return items;
}

/** Measured contrast is a little lower than the colours' own: letter edges, and colours read in whole steps. */
const PIXEL_TOLERANCE = 0.2;
/** A letter pixel counts when the letter covers most of it; its edge pixels are a mix of both colours. */
const MIN_COVER = 0.7;

/**
 * Contrast of every text from the page as it is drawn (two-agent plan A11.4), for the design agent's pages: a glow, a
 * drawn shape, a glass card and a picture all have no single colour, and the estimate above then takes the page's.
 * Each letter pixel is compared with the same pixel without the words, so highlighted words, see-through text and
 * coloured runs count as they look. Squares as in checkWordsOnPicture: one lost word is found in a long headline.
 */
export function checkWordPixels(m: PageMeasurement, { full, noText, onlyText }: PictureShots): CheckItem[] {
  const items: CheckItem[] = [];
  const { width, height } = full;
  const ratios = new Map<number, number>();
  const ratioOf = (text: number[], behind: number[]) => {
    const [a, b] = [text, behind].map((c) => c.map((v) => Math.max(0, Math.min(255, Math.round(v))) >> 2)) as [number[], number[]];
    const key = [...a, ...b].reduce((k, v) => k * 64 + v, 0);
    let r = ratios.get(key);
    if (r === undefined) {
      const hex = (c: number[]) => rgbToHex({ r: (c[0]! << 2) | 2, g: (c[1]! << 2) | 2, b: (c[2]! << 2) | 2 });
      ratios.set(key, r = contrastRatio(hex(a), hex(b)));
    }
    return r;
  };
  for (const n of m.nodes) {
    if (n.kind !== 'text' || n.decoration) continue;
    const x0 = Math.max(0, Math.round(n.box.x)), x1 = Math.min(width, Math.round(n.box.x + n.box.w));
    const y0 = Math.max(0, Math.round(n.box.y)), y1 = Math.min(height, Math.round(n.box.y + n.box.h));
    const side = Math.max(16, Math.round((n.fontSizePx ?? 32) / 2));
    let squares = 0, lost = 0, faint = 0, worst = Infinity;
    for (let sy = y0; sy < y1; sy += side) {
      for (let sx = x0; sx < x1; sx += side) {
        const seen: number[] = [];
        let unpainted = 0;
        for (let y = sy; y < Math.min(sy + side, y1); y++) {
          for (let x = sx; x < Math.min(sx + side, x1); x++) {
            const i = (y * width + x) * 4;
            const cover = 1 - onlyText.data[i]! / 255;
            if (cover < MIN_COVER) continue;
            const behind = [noText.data[i]!, noText.data[i + 1]!, noText.data[i + 2]!];
            const text = behind.map((b, c) => b + (full.data[i + c]! - b) / cover);
            if (text.every((v, c) => Math.abs(v - behind[c]!) <= 4)) unpainted++;
            seen.push(ratioOf(text, behind));
          }
        }
        if (seen.length < side * side * 0.03) continue;
        squares++;
        // The middle pixel of the square: grain and a letter's edge do not decide.
        const ratio = seen.sort((p, q) => p - q)[seen.length >> 1]!;
        if (ratio < MIN_CONTRAST - PIXEL_TOLERANCE) { faint++; worst = Math.min(worst, ratio); }
        if (unpainted > seen.length / 2) lost++;
      }
    }
    if (faint < Math.min(2, squares) || !faint) continue;
    const percent = Math.max(1, Math.round((faint / squares) * 100));
    const part = percent >= 95 ? nameOf(n) : `${percent}% of the words of ${nameOf(n)}`;
    if (lost > faint / 2) {
      items.push(item(m, n, 'contrast', `${part} cannot be seen: another part covers the words, or they have the colour of what is behind them`, { percent }));
      continue;
    }
    const shown = Math.round(worst * 10) / 10;
    items.push(item(m, n, 'contrast', `${part} is hard to read: contrast ${shown}:1 against what is drawn behind it; needs ${MIN_CONTRAST}:1. Change the words' colour, calm what is behind them, or put a solid panel there`, { ratio: shown, percent }));
  }
  return items;
}

/**
 * The first colour, of those given, that reads on what is really drawn behind a text, or null when none does. By the same
 * squares as checkWordPixels, so that a text in this colour is not reported again.
 */
export function readableOn(n: MeasuredNode, { noText, onlyText }: PictureShots, colors: Hex[]): Hex | null {
  const { width, height } = noText;
  const [x0, x1] = [Math.max(0, Math.round(n.box.x)), Math.min(width, Math.round(n.box.x + n.box.w))];
  const [y0, y1] = [Math.max(0, Math.round(n.box.y)), Math.min(height, Math.round(n.box.y + n.box.h))];
  const side = Math.max(16, Math.round((n.fontSizePx ?? 32) / 2));
  // Colours in steps of 4: enough for a contrast, and few enough to be worked out once each.
  const squares: number[][] = [];
  for (let sy = y0; sy < y1; sy += side) for (let sx = x0; sx < x1; sx += side) {
    const behind: number[] = [];
    for (let y = sy; y < Math.min(sy + side, y1); y++) for (let x = sx; x < Math.min(sx + side, x1); x++) {
      const i = (y * width + x) * 4;
      if (1 - onlyText.data[i]! / 255 >= MIN_COVER) behind.push(((noText.data[i]! >> 2) << 12) | ((noText.data[i + 1]! >> 2) << 6) | (noText.data[i + 2]! >> 2));
    }
    if (behind.length >= side * side * 0.03) squares.push(behind);
  }
  if (!squares.length) return null;
  return colors.find((color) => {
    const ratios = new Map<number, number>();
    const ratio = (c: number) => { let r = ratios.get(c); if (r === undefined) ratios.set(c, r = contrastRatio(color, rgbToHex({ r: ((c >> 12) << 2) | 2, g: (((c >> 6) & 63) << 2) | 2, b: ((c & 63) << 2) | 2 }))); return r; };
    const faint = squares.filter((sq) => sq.map(ratio).sort((p, q) => p - q)[sq.length >> 1]! < MIN_CONTRAST).length;
    return faint < Math.min(2, squares.length);
  }) ?? null;
}

/** Every pure layout check for one page, overflow first. `estimate: false` leaves the contrast to checkWordPixels. */
export function runLayoutChecks(design: Design, pageId: string, m: PageMeasurement, brand: BrandKit, opts: { estimate?: boolean } = {}): CheckItem[] {
  const page = design.pages.find((p) => p.id === pageId);
  return [
    ...checkOverflow(m),
    ...checkLineThrough(m),
    ...checkMargins(m, brand),
    ...checkTextSize(m, brand),
    ...checkOverlap(m),
    ...checkFooterClear(m),
    ...(page && opts.estimate !== false ? checkContrastEstimate(m, design, page) : []),
  ];
}
