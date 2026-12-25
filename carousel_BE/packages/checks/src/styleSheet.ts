import {
  FONT_ROLES, hexToRgb, isFilledPage, isHex, PAGE_FOOTER_NAME, rgbToHex, SHEET_SMALL_PX,
  type BackgroundLayer, type CheckItem, type Design, type FontRole, type Hex, type MeasuredNode, type Node, type Page, type PageMeasurement, type Rgb, type SheetSize, type StyleSheet,
} from '@vb/schema';

/**
 * The style sheet, enforced (docs/carousel-plan.md 3.2). `applyStyleSheet` sets what code can set without judgement: the
 * font and size of every text by its job, colours, corners and line widths. `checkStyleSheet` names what only a new
 * drawing can put right: where the title stands.
 */

type Role = NonNullable<Page['role']>;
type TextNode = Node & { runs?: { text: string }[]; style?: Record<string, string>; attrs?: Record<string, string>; children?: Node[]; tag?: string };

/** The sizes and fonts a text role may use, the usual one first. The cover and the closing may be bolder. */
const SIZES: Record<string, (r: Role) => SheetSize[]> = {
  headline: (r) => (r === 'cover' ? ['coverTitle'] : r === 'closing' ? ['title', 'coverTitle'] : ['title']),
  title: () => ['item'], subtitle: () => ['item', 'body'], body: () => ['body'],
  label: () => ['label'], caption: () => ['label'], source: () => ['label'], brand: () => ['label'],
  number: () => ['number', 'title', 'item'],
};
const FONTS: Record<string, FontRole[]> = {
  headline: ['heading'], title: ['secondary', 'heading'], subtitle: ['secondary', 'body'], body: ['body'],
  label: ['body', 'accent', 'secondary'], caption: ['body', 'accent', 'secondary'], source: ['body', 'accent'], brand: ['body', 'accent', 'secondary'],
  number: ['accent', 'heading'],
};
const pageRole = (design: Design, i: number): Role => design.pages[i]!.role ?? (i === 0 ? 'cover' : 'content');
const px = (v: string | undefined): number | null => { const m = /^\s*(\d+(?:\.\d+)?)px\s*$/.exec(v ?? ''); return m ? Number(m[1]) : null; };
const nearest = (xs: number[], n: number) => xs.reduce((a, x) => (Math.abs(x - n) < Math.abs(a - n) ? x : a));
const fontVar = (v: string | undefined): FontRole | null => FONT_ROLES.find((r) => new RegExp(`^\\s*var\\(\\s*--font-${r}\\s*\\)`).test(v ?? '')) ?? null;

// ── Colours ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** How far, in RGB, a colour may be from a tone of the sheet's colours and still count as one. */
const TONE_DISTANCE = 26;
const BASE = ['bg', 'panel', 'ink', 'accent', 'accent2'] as const;
const dist = (a: Rgb, b: Rgb) => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);

const ENDS = ['#000000', '#FFFFFF'] as const;
const mixAt = (a: Rgb, b: Rgb, t: number): Rgb => ({ r: a.r + t * (b.r - a.r), g: a.g + t * (b.g - a.g), b: a.b + t * (b.b - a.b) });
/** The mix of two colours that comes nearest: which two, how much of the second, and how far off it is. */
function nearestMix(p: Rgb, colours: Rgb[]): { i: number; j: number; t: number; at: Rgb; d: number } {
  let best = { i: 0, j: 0, t: 0, at: p, d: Infinity };
  for (let i = 0; i < colours.length; i++) for (let j = i; j < colours.length; j++) {
    const a = colours[i]!, b = colours[j]!;
    const [x, y, z] = [b.r - a.r, b.g - a.g, b.b - a.b];
    const len = x * x + y * y + z * z;
    const t = len ? Math.min(1, Math.max(0, ((p.r - a.r) * x + (p.g - a.g) * y + (p.b - a.b) * z) / len)) : 0;
    const at = mixAt(a, b, t);
    const d = dist(p, at);
    if (d < best.d) best = { i, j, t, at, d };
  }
  return best;
}

/** The colour itself when it is a tone of the sheet (a mix of two of its colours, or of one with black or white); else the nearest tone. */
export function sheetTone(hex: Hex, tokens: StyleSheet['tokens']): Hex {
  const best = nearestMix(hexToRgb(hex), [...BASE.flatMap((t) => (tokens[t] ? [hexToRgb(tokens[t]!)] : [])), ...ENDS.map(hexToRgb)]);
  return best.d <= TONE_DISTANCE ? hex : rgbToHex(best.at);
}

const isDark = (t: StyleSheet['tokens']) => { const l = (h: Hex | undefined) => { const c = hexToRgb(h ?? '#000000'); return 0.3 * c.r + 0.59 * c.g + 0.11 * c.b; }; return l(t.bg) < l(t.ink); };
/** Whether the look turns from dark to light or back: then what lay deeper must not become a smudge. */
export const turnsOver = (from: StyleSheet['tokens'], to: StyleSheet['tokens']): boolean => isDark(from) !== isDark(to);

/** The same mix of the new colours: a shadow stays a shadow when the colours change. When dark turns light, black and white change places. */
function retone(hex: Hex, from: StyleSheet['tokens'], to: StyleSheet['tokens']): Hex {
  const both = BASE.filter((t) => from[t] && to[t]);
  const m = nearestMix(hexToRgb(hex), [...both.map((t) => hexToRgb(from[t]!)), ...ENDS.map(hexToRgb)]);
  const news = [...both.map((t) => hexToRgb(to[t]!)), ...(turnsOver(from, to) ? [...ENDS].reverse() : ENDS).map(hexToRgb)];
  return rgbToHex(mixAt(news[m.i]!, news[m.j]!, m.t));
}

const HEX = /#[0-9a-f]{6}\b/gi;
const RGBA = /rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/gi;

// ── Applying ─────────────────────────────────────────────────────────────────────────────────────────────────────

const PILL_MIN = 100;
/** Strokes thicker than this many line widths are shapes (a ring, a bar), not lines. */
const LINE_MAX = 3;

/** The design with the sheet's fonts, sizes, colours, corners and line widths, and what was changed, in words. */
export function applyStyleSheet(design: Design, sheet: StyleSheet): { design: Design; changed: string[] } {
  const colours = new Map<string, string>();
  const sizes: string[] = [];
  const other = new Set<string>();
  const tone = (hex: string): string => {
    const to = sheetTone(hex.toUpperCase() as Hex, sheet.tokens);
    if (to.toUpperCase() === hex.toUpperCase()) return hex;
    colours.set(hex.toUpperCase(), to);
    return to;
  };
  const recolour = (v: string) => v.replace(HEX, tone).replace(RGBA, (m, r: string, g: string, b: string) => {
    const from = rgbToHex({ r: +r, g: +g, b: +b });
    const to = tone(from);
    if (to === from) return m;
    const c = hexToRgb(to);
    return `rgba(${c.r},${c.g},${c.b}`;
  });
  const corners = (v: string) => v.replace(/(\d+(?:\.\d+)?)px/g, (m, n: string) => {
    const x = Number(n);
    if (x === 0 || x >= PILL_MIN) return m;
    const to = nearest([...new Set([0, Math.round(sheet.corner / 2), sheet.corner])], x);
    if (to !== x) other.add(`corners are ${sheet.corner}px or half of it`);
    return `${to}px`;
  });
  const lineWidth = (n: number): number => {
    if (!(n > 0) || n > sheet.line * LINE_MAX) return n;
    const to = nearest([...new Set([Math.max(1, Math.round(sheet.line / 2)), sheet.line, sheet.line * 2])], n);
    if (to !== n) other.add(`lines are ${sheet.line}px, half or double`);
    return to;
  };

  const visit = (node: Node, role: Role, inherited: number | null, hidden: boolean, around: string | null, footer: boolean): Node => {
    const n = node as TextNode;
    const deco = hidden || n.role === 'decoration';
    // A title written as a box with one part per line: the parts have the job of the box.
    const job = n.role ?? around;
    const inFooter = footer || n.name === PAGE_FOOTER_NAME;
    const style = n.style ? { ...n.style } : undefined;
    const attrs = n.attrs ? { ...n.attrs } : undefined;
    if (style) for (const [k, v] of Object.entries(style)) {
      const was = recolour(v);
      style[k] = /radius$/.test(k) ? corners(was) : /^border/.test(k) ? was.replace(/(\d+(?:\.\d+)?)px/g, (_m, x: string) => `${lineWidth(Number(x))}px`) : was;
    }
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      attrs[k] = recolour(v);
      if (k === 'stroke-width' && /^\d+(\.\d+)?$/.test(v.trim())) attrs[k] = String(lineWidth(Number(v)));
      if (k === 'font-family' && !fontVar(v)) attrs[k] = 'var(--font-body)';
    }
    const own = px(style?.['font-size']);
    const out = { ...n, ...(style ? { style } : {}), ...(attrs ? { attrs } : {}) } as TextNode & { color?: string };
    if (typeof out.color === 'string' && isHex(out.color)) out.color = tone(out.color);
    if (Array.isArray(n.runs)) {
      out.runs = n.runs.map((r) => { const c = (r as { color?: string }).color; return c && isHex(c) ? { ...r, color: tone(c) } : r; });
      if (!deco && n.tag !== 'text' && n.runs.some((r) => r.text.trim())) {
        const allowed = SIZES[job ?? '']?.(role) ?? (['label', 'body', 'item', 'title'] satisfies SheetSize[]);
        const now = own ?? inherited;
        const to = inFooter || job === 'source' ? SHEET_SMALL_PX : now === null ? sheet.sizes[allowed[0]!] : nearest(allowed.map((a) => sheet.sizes[a]), now);
        if (now !== to) sizes.push(`${n.id} "${n.name ?? n.role ?? 'Text'}" ${now === null ? 'is' : `${now}px is now`} ${to}px (${to === SHEET_SMALL_PX ? 'footer and source lines' : allowed.find((a) => sheet.sizes[a] === to)})`);
        const fonts = FONTS[job ?? ''] ?? [...FONT_ROLES];
        const asked = fontVar(style?.['font-family']);
        const font = asked && fonts.includes(asked) ? asked : job ? fonts[0]! : asked ?? 'body';
        // Written on the text itself, so nothing it stands in can change it.
        out.style = { ...out.style, 'font-size': `${to}px`, 'font-family': `var(--font-${font})`, 'font-weight': `var(--weight-${font})` };
      }
    }
    if (Array.isArray(n.children)) out.children = n.children.map((c) => visit(c, role, own ?? inherited, deco, job && SIZES[job] ? job : null, inFooter));
    return out as Node;
  };
  /** A slide filled from a template keeps its own sizes, corners and lines: its layout is made for them. Colours still follow. */
  const recoloured = (node: Node): Node => {
    const n = node as TextNode & { color?: string };
    const each = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, recolour(v)]));
    return {
      ...n, ...(n.style ? { style: each(n.style) } : {}), ...(n.attrs ? { attrs: each(n.attrs) } : {}), ...(typeof n.color === 'string' && isHex(n.color) ? { color: tone(n.color) } : {}),
      ...(n.children ? { children: n.children.map(recoloured) } : {}),
    } as Node;
  };
  const pages = design.pages.map((p, i) => ({ ...p, root: isFilledPage(p) ? recoloured(p.root) as Page['root'] : visit(p.root, pageRole(design, i), null, false, null, false) as Page['root'] }));
  return {
    design: { ...design, theme: sheet.theme, tokens: sheet.tokens as Design['tokens'], fonts: sheet.fonts, pages },
    changed: [...sizes, ...[...colours].map(([a, b]) => `${a} is not a colour of the sheet: ${b} is used`), ...other],
  };
}

// ── A new sheet for a finished carousel ──────────────────────────────────────────────────────────────────────────

/** Background layers with their own colours following the new ones; names of colours follow by themselves. */
export const retoneLayers = (layers: BackgroundLayer[], from: StyleSheet['tokens'], to: StyleSheet['tokens']): BackgroundLayer[] =>
  layers.map((l) => {
    const tone = <T,>(v: T): T => (typeof v === 'string' && isHex(v) ? retone(v.toUpperCase() as Hex, from, to) as T : v);
    const next = Object.fromEntries(Object.entries(l).map(([k, v]) => [k, tone(v)])) as typeof l;
    return next.type === 'gradient' && next.via ? { ...next, via: next.via.map((s) => ({ ...s, color: tone(s.color) })) } : next;
  });

/**
 * The carousel in a new style sheet: the same words, drawings and places; colours, fonts, sizes, corners and lines follow the
 * new sheet by the job they had in the old one. A filled slide keeps its own sizes, as when it was made.
 */
export function restyleDesign(design: Design, from: StyleSheet, to: StyleSheet): Design {
  const recolours = BASE.some((t) => from.tokens[t] !== to.tokens[t]);
  const tone = (hex: string) => (recolours ? retone(hex.toUpperCase() as Hex, from.tokens, to.tokens) : hex);
  const recolour = (v: string) => v.replace(HEX, tone).replace(RGBA, (m, r: string, g: string, b: string) => {
    if (!recolours) return m;
    const c = hexToRgb(tone(rgbToHex({ r: +r, g: +g, b: +b })) as Hex);
    return `rgba(${c.r},${c.g},${c.b}`;
  });
  const scaled = (n: number, was: number, now: number) => { if (was === now) return n; const f = [0.5, 1, 2].find((x) => Math.abs(n - was * x) < 1); return f === undefined ? n : Math.round(now * f * 10) / 10; };
  const pxs = (v: string, was: number, now: number, factorMax: number) => v.replace(/(\d+(?:\.\d+)?)px/g, (m, n: string) => (Number(n) > was * factorMax ? m : `${scaled(Number(n), was, now)}px`));
  const visit = (node: Node, role: Role, around: string | null, filled: boolean): Node => {
    const n = node as TextNode & { color?: string };
    const job = n.role ?? around;
    const style = n.style ? Object.fromEntries(Object.entries(n.style).map(([k, v]) => {
      const c = recolour(v);
      if (filled) return [k, c];
      if (/radius$/.test(k)) return [k, pxs(c, from.corner, to.corner, 1)];
      if (/^border/.test(k)) return [k, pxs(c, from.line, to.line, 2)];
      if (k === 'font-size' && px(v) !== null) {
        const mine = SIZES[job ?? '']?.(role) ?? [];
        const name = [...mine, ...(Object.keys(from.sizes) as SheetSize[])].find((s) => from.sizes[s] === px(v));
        return [k, name ? `${to.sizes[name]}px` : c];
      }
      return [k, c];
    })) : undefined;
    const attrs = n.attrs ? Object.fromEntries(Object.entries(n.attrs).map(([k, v]) => [k, k === 'stroke-width' && !filled && /^\d+(\.\d+)?$/.test(v.trim()) ? String(scaled(Number(v), from.line, to.line)) : recolour(v)])) : undefined;
    return {
      ...n, ...(style ? { style } : {}), ...(attrs ? { attrs } : {}), ...(typeof n.color === 'string' && isHex(n.color) ? { color: tone(n.color) } : {}),
      ...(n.runs ? { runs: n.runs.map((r) => { const c = (r as { color?: string }).color; return c && isHex(c) ? { ...r, color: tone(c) } : r; }) } : {}),
      ...(n.children ? { children: n.children.map((c) => visit(c, role, job && SIZES[job] ? job : null, filled)) } : {}),
    } as Node;
  };
  const pages = design.pages.map((p, i) => ({
    ...p, root: visit(p.root, pageRole(design, i), null, isFilledPage(p)) as Page['root'],
    background: recolours ? retoneLayers(p.background, from.tokens, to.tokens) : p.background,
  }));
  // Other colours or fonts are no reason to touch the size of anything: the panels do not either.
  const same = from.line === to.line && from.corner === to.corner && (Object.keys(to.sizes) as SheetSize[]).every((k) => from.sizes[k] === to.sizes[k]);
  if (same) return { ...design, pages, theme: to.theme, tokens: { ...design.tokens, ...to.tokens }, fonts: to.fonts };
  return applyStyleSheet({ ...design, pages }, to).design;
}

// ── Checking ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** How far a title may stand from its place before a swipe shows a jump. */
const TITLE_SLACK = 8;

/** The brand kit's numbers replaced by the sheet's, so the checks that read them judge a slide by its own sheet. */
export function sheetTypeScale(sheet: StyleSheet): Record<string, number> {
  const s = sheet.sizes;
  return { caption: s.label, body: s.body, lead: s.body, h3: s.item, h2: s.item, h1: s.title, display: s.title, hero: s.coverTitle, jumbo: s.number };
}

/** What a slide does against its sheet that code cannot put right by itself. The cover and the closing place their title freely. */
export function checkStyleSheet(design: Design, ms: Record<string, PageMeasurement>, sheet: StyleSheet): CheckItem[] {
  return design.pages.flatMap((page, i): CheckItem[] => {
    const m = ms[page.id];
    const item = (n: Pick<MeasuredNode, 'id' | 'name'>, message: string, suggestion: string): CheckItem =>
      ({ check: 'consistency', severity: 'error', pageId: page.id, nodeId: n.id, nodeName: n.name ?? 'Title', message, suggestion });
    if (!m || !m.nodes.length) return [];
    // Words inside an SVG scale with it, so code cannot set their size; it can say when they come out too small.
    const least = sheet.sizes.label;
    const small = m.nodes.filter((n) => n.kind === 'text' && n.inSvg && !n.decoration && n.fontSizePx !== undefined && n.fontSizePx < least - 1)
      .map((n) => item(n, `The words "${n.name ?? 'Text'}" in the drawing come out at ${Math.round(n.fontSizePx!)}px; a label is at least ${least}px, or nobody reads it on a phone`, `Write it larger, or set it as HTML beside the part it names`));
    // A filled slide's title stands where its template puts it.
    if (isFilledPage(page)) return [];
    if (pageRole(design, i) !== 'content') return small;
    const heads = m.nodes.filter((n) => n.kind === 'text' && n.role === 'headline' && !n.decoration);
    const place = `x ${sheet.title.align === 'left' ? sheet.margin : 'centred on 540'}, y ${sheet.title.top}`;
    if (!heads.length) return [...small, item({ id: page.root.id, name: page.root.name }, `The slide has no title: give the text of the title data-role="headline" (${place})`, 'Set role to "headline"')];
    const h = heads.reduce((a, n) => (n.box.y < a.box.y ? n : a));
    const x = sheet.title.align === 'left' ? h.box.x - sheet.margin : h.box.x + h.box.w / 2 - m.w / 2;
    const y = h.box.y - sheet.title.top;
    if (Math.abs(x) <= TITLE_SLACK && Math.abs(y) <= TITLE_SLACK) return small;
    const at = `x ${Math.round(sheet.title.align === 'left' ? h.box.x : h.box.x + h.box.w / 2)}, y ${Math.round(h.box.y)}`;
    return [...small, item(h, `The title stands at ${at}; on every slide between the cover and the closing it stands at ${place}, so it does not jump when a person swipes`, `Move it to ${place}`)];
  });
}
