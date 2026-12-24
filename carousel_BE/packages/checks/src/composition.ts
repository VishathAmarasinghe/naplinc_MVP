import {
  BALANCED_LAYOUTS, BARE_LINES_MIN, BIG_STATEMENT_BALANCE, FILL_MAX_GAP, FOOTER_NAME, FOOTER_ZONE, HEADLINE_MAX_WORDS, HOLLOW_MAX_RUN, HOLLOW_MIN_COVER, LARGEST_GAP_ERROR_PX,
  LARGEST_GAP_MAX, MIN_BODY_PX, PANEL_MIN_H, SVG_CARD_MIN_W, TEXT_ROLES, THIN_LINE_PX, TYPE_RATIO_MIN, USABLE_AREA,
  type CheckItem, type Design, type MeasuredNode, type Node, type Page, type PageMeasurement,
} from '@vb/schema';
import { pageColor } from './layout.ts';

/**
 * Composition checks (SYSTEM-CHANGES §4): fill, balance and the type system, measured on the rendered page. They catch
 * what the vision review is weakest at: content that stops early, a band of empty space, sizes that drift.
 */

export type CheckMode = 'generation' | 'edit';
export type CompositionOpts = {
  /** Fill is an error on generation and a warning on edits (the user may want the space). */
  mode: CheckMode;
  /** The composition family of the page: a balanced layout (BALANCED_LAYOUTS) balances the space around its focal part instead of capping gaps. */
  layout?: string;
  /** Words per page allowed on the platform (platforms.json maxWords). */
  maxWords?: number;
  /** The brief's core message: a text that says it again is a warning (vb4 P2.4). */
  coreMessage?: string;
  /** The platform's rules (vb4 P7.3), on generation only: over the word budget is an error; the smallest body text. */
  strictWords?: boolean;
  minBody?: number;
  /** Stricter fill (the design agent's pages): see SpaceOpts. */
  fillMaxGap?: number;
  balancedFill?: boolean;
};

const nameOf = (n: MeasuredNode) => n.name ?? `${n.kind} ${n.id}`;
const px = (n: number) => Math.round(n);
const bottom = (n: MeasuredNode) => n.box.y + n.box.h;
const isRoot = (n: MeasuredNode) => n.parentId === undefined;

function item(m: PageMeasurement, n: MeasuredNode, check: CheckItem['check'], severity: CheckItem['severity'], message: string, measured?: CheckItem['measured']): CheckItem {
  return { check, severity, pageId: m.pageId, nodeId: n.id, nodeName: nameOf(n), message, ...(measured ? { measured } : {}) };
}

/** A part that takes part in the composition: drawn, laid out by the page, not decoration, not the code-made footer. */
const counts = (n: MeasuredNode) => !n.decoration && n.kind !== 'spacer' && n.name !== FOOTER_NAME && n.box.w >= 1 && n.box.h >= 1;

/**
 * The page's top-level groups: the root's children, with the part named "Body" replaced by its children. When the
 * Body holds a single wrapper (a list inside a `flex:1` Body), the wrapper is opened too, so a list that stops halfway
 * down is measured by its items, not by the stretched box around them.
 */
export function topLevelGroups(m: PageMeasurement): MeasuredNode[] {
  const root = m.nodes.find(isRoot);
  if (!root) return [];
  const childrenOf = (id: string) => m.nodes.filter((n) => n.parentId === id && counts(n));
  const out: MeasuredNode[] = [];
  for (const c of childrenOf(root.id)) {
    if (c.name?.toLowerCase() !== 'body') { out.push(c); continue; }
    let inner = childrenOf(c.id);
    if (inner.length === 1 && childrenOf(inner[0]!.id).length > 1) inner = childrenOf(inner[0]!.id);
    out.push(...(inner.length ? inner : [c]));
  }
  return out;
}

/** Where the page's content is: the parts that draw something, and the page around them. */
type PageModel = {
  byId: Map<string, MeasuredNode>;
  /** Parts that draw something, as content boxes (a tall panel is left out: its content counts instead). */
  content: MeasuredNode[];
  /** Panels: parts with their own background or border, not lines, not full-bleed fields. */
  panels: MeasuredNode[];
  /** Is `n` inside `of` (or `of` itself)? */
  within: (n: MeasuredNode, of: MeasuredNode) => boolean;
};

const CONTENT_KINDS = new Set<MeasuredNode['kind']>(['text', 'icon', 'image', 'block', 'blockItem']);
/** A rule, rail or connector: thin one way and long the other (the measurer's definition of a drawn line). Dots and pills are content. */
const thin = (n: MeasuredNode) => (n.box.w <= THIN_LINE_PX && n.box.h >= LINE_MIN_LENGTH) || (n.box.h <= THIN_LINE_PX && n.box.w >= LINE_MIN_LENGTH);
const LINE_MIN_LENGTH = 40;
/** A colour field that runs to the page edge is page background, not a panel (a split page's coloured half). */
const bleeds = (n: MeasuredNode, m: PageMeasurement) => n.box.x <= 0.5 || n.box.y <= 0.5 || n.box.x + n.box.w >= m.w - 0.5 || bottom(n) >= m.h - 0.5;

function pageModel(m: PageMeasurement, pageBg: string | null | undefined): PageModel {
  // Block items carry their block's id (and the block as parent): parts are found by id among the others.
  const byId = new Map(m.nodes.filter((n) => n.kind !== 'blockItem').map((n) => [n.id, n]));
  const parentOf = (n: MeasuredNode) => (n.parentId === undefined ? undefined : byId.get(n.parentId));
  const ancestry = (n: MeasuredNode) => {
    const out: MeasuredNode[] = [];
    for (let c: MeasuredNode | undefined = n; c && !out.includes(c); c = parentOf(c)) out.push(c);
    return out;
  };
  // Decoration, spacers, the code-made footer and whatever sits in the footer zone take no part, nor anything inside them.
  const left = (n: MeasuredNode) => ancestry(n).some((a) => a.decoration || a.kind === 'spacer' || a.name === FOOTER_NAME) || n.box.y >= FOOTER_ZONE.top || n.box.w < 1 || n.box.h < 1;
  /** `bgColor` is the colour behind a part (its own or an ancestor's): the part has its own when it differs from its parent's. */
  const ownBackground = (n: MeasuredNode) => {
    const mine = n.bgColor ?? null;
    const theirs = parentOf(n)?.bgColor ?? null;
    if (mine === theirs) return false;
    if (mine === null) return true; // a gradient or image of its own hides the parent's colour
    return !(theirs === null && pageBg && mine.toUpperCase() === pageBg.toUpperCase());
  };
  const panels = m.nodes.filter((n) => !isRoot(n) && n.kind === 'element' && !left(n) && !thin(n) && !bleeds(n, m) && (ownBackground(n) || n.bordered === true));
  const panelIds = new Set(panels.map((n) => n.id));
  const content = m.nodes.filter((n) => !isRoot(n) && !left(n) && (CONTENT_KINDS.has(n.kind) || diagramPart(n) || (panelIds.has(n.id) && n.box.h <= PANEL_MIN_H)));
  const within = (n: MeasuredNode, of: MeasuredNode) => ancestry(n).includes(of);
  return { byId, content, panels, within };
}

/**
 * A drawn part of a diagram (vb4 P3.2): filled shapes and closed outlines are content, like an icon. Lines and long open
 * strokes (a rail, a winding path) are not, or they would hide the empty space beside them; nor is a tall, wide shape,
 * which is a card or a backdrop drawn in SVG.
 */
const diagramPart = (n: MeasuredNode) => n.drawn !== undefined && !thin(n) && (n.box.h <= PANEL_MIN_H || (n.drawn !== 'stroke' && n.box.w < SVG_CARD_MIN_W));

export type ContentBand = { top: number; bottom: number; nodes: MeasuredNode[] };

/** Content boxes merged into horizontal bands, top to bottom: the runs between bands are the page's empty space. */
function bandsOf(content: MeasuredNode[]): ContentBand[] {
  const bands: ContentBand[] = [];
  for (const n of [...content].sort((a, b) => a.box.y - b.box.y || bottom(b) - bottom(a))) {
    const last = bands[bands.length - 1];
    if (last && n.box.y <= last.bottom) { last.bottom = Math.max(last.bottom, bottom(n)); last.nodes.push(n); }
    else bands.push({ top: n.box.y, bottom: bottom(n), nodes: [n] });
  }
  return bands;
}

/**
 * The page's content bands (vb4 P1.1): every text, icon, image and block, and every panel (own background or border) up
 * to 200px tall, merged by vertical overlap. Layout boxes, lines, decoration, spacers and the footer are not content, so
 * a box stretched with `flex:1` cannot hide the empty space inside it. `pageBg` is the page's own colour.
 */
export function contentBands(m: PageMeasurement, pageBg?: string | null): ContentBand[] {
  return bandsOf(pageModel(m, pageBg).content);
}

const balanced = (layout?: string) => layout !== undefined && (BALANCED_LAYOUTS as readonly string[]).includes(layout);
const lowestOf = (b: ContentBand) => b.nodes.reduce((a, c) => (bottom(c) > bottom(a) ? c : a));
const topmostOf = (b: ContentBand) => b.nodes.reduce((a, c) => (c.box.y < a.box.y ? c : a));

export type SpaceOpts = {
  layout?: string; pageBg?: string | null;
  /** The most empty space allowed above the footer (default FILL_MAX_GAP). */
  fillMaxGap?: number;
  /** Hold a balanced layout to fill too: the space below its content may be at most the space above it, plus the balance share. */
  balancedFill?: boolean;
};

/**
 * The last content band ends at y ≥ 1206 − 96 (or `fillMaxGap`). Error on generation, warning on edits. A balanced layout
 * (one focal part) is held to the balance of the space around it instead (checkLargestGap), unless `balancedFill`: then
 * the space below its content may be at most the space above it, plus the balance share, so a centred page stays centred.
 */
export function checkFill(m: PageMeasurement, mode: CheckMode, opts: SpaceOpts = {}): CheckItem[] {
  const centred = balanced(opts.layout);
  if (centred && !opts.balancedFill) return [];
  const bands = contentBands(m, opts.pageBg);
  if (!bands.length) return [];
  const lowest = lowestOf(bands[bands.length - 1]!);
  const empty = USABLE_AREA.bottom - bottom(lowest);
  const max = opts.fillMaxGap ?? FILL_MAX_GAP;
  const severity = mode === 'generation' ? 'error' : 'warning';
  if (centred) {
    const above = Math.max(0, bands[0]!.top - USABLE_AREA.top);
    if (px(empty) <= Math.max(max, above * (1 + BIG_STATEMENT_BALANCE))) return [];
    return [item(m, lowest, 'fill', severity,
      `Content ends at y ${px(bottom(lowest))}; ${px(empty)}px is empty below it and ${px(above)}px above it: on a centred page the space below may be at most ${BIG_STATEMENT_BALANCE * 100}% more than above`, { px: px(empty) })];
  }
  if (px(empty) <= max) return [];
  return [item(m, lowest, 'fill', severity,
    `Content ends at y ${px(bottom(lowest))}; ${px(empty)}px of the usable area is empty above the footer (at most ${max}px)`, { px: px(empty) })];
}

/** The focal band of a balanced page: the one holding the headline, else the largest number or text, else the tallest. */
function focalBand(bands: ContentBand[]): ContentBand {
  const texts = bands.flatMap((b) => b.nodes).filter((n) => n.kind === 'text' && n.fontSizePx !== undefined);
  const biggest = (list: MeasuredNode[]) => (list.length ? list.reduce((a, c) => (c.fontSizePx! > a.fontSizePx! ? c : a)) : undefined);
  const focal = bands.flatMap((b) => b.nodes).find((n) => n.role === 'headline') ?? biggest(texts.filter((n) => n.role === 'number')) ?? biggest(texts);
  return (focal && bands.find((b) => b.nodes.includes(focal))) ?? bands.reduce((a, c) => (c.bottom - c.top > a.bottom - a.top ? c : a));
}

/**
 * The largest empty run between content bands is at most 96px. On generation a longer run is an error; on edits a
 * warning, and an error over 30% of the usable height. On a balanced layout the runs above and below the focal part may
 * be longer, as long as they differ by at most 25%; with no run over the cap there is nothing to balance.
 */
export function checkLargestGap(m: PageMeasurement, mode: CheckMode, opts: SpaceOpts = {}): CheckItem[] {
  const model = pageModel(m, opts.pageBg);
  const bands = bandsOf(model.content);
  if (!bands.length) return [];
  const items: CheckItem[] = [];
  const focal = balanced(opts.layout) ? focalBand(bands) : null;
  if (focal) {
    const i = bands.indexOf(focal);
    const above = focal.top - Math.max(USABLE_AREA.top, i > 0 ? bands[i - 1]!.bottom : -Infinity);
    const below = Math.min(USABLE_AREA.bottom, i < bands.length - 1 ? bands[i + 1]!.top : Infinity) - focal.bottom;
    const diff = Math.abs(above - below);
    if (px(Math.max(above, below)) > LARGEST_GAP_MAX && diff > BIG_STATEMENT_BALANCE * Math.max(above, below)) {
      const part = focal.nodes.find((n) => n.role === 'headline') ?? topmostOf(focal);
      items.push(item(m, part, 'largestGap', 'error',
        `${nameOf(part)} has ${px(above)}px above and ${px(below)}px below; on a big statement they may differ by at most ${BIG_STATEMENT_BALANCE * 100}%`, { px: px(diff) }));
    }
  }
  for (let i = 1; i < bands.length; i++) {
    const upper = bands[i - 1]!, lower = bands[i]!;
    const run = lower.top - upper.bottom;
    if (px(run) <= LARGEST_GAP_MAX || (focal && (upper === focal || lower === focal))) continue;
    const severity = mode === 'generation' || px(run) > LARGEST_GAP_ERROR_PX ? 'error' : 'warning';
    const above = lowestOf(upper), next = topmostOf(lower);
    // The box that hides the run: the smallest layout box stretched over most of it, around content above the run.
    const overlap = (n: MeasuredNode) => Math.min(bottom(n), lower.top) - Math.max(n.box.y, upper.bottom);
    const hider = m.nodes
      .filter((n) => !isRoot(n) && n.kind === 'element' && counts(n) && !thin(n) && overlap(n) > LARGEST_GAP_MAX && upper.nodes.some((c) => c !== n && model.within(c, n)) && !lower.nodes.some((c) => model.within(c, n)))
      .reduce<MeasuredNode | undefined>((a, c) => (!a || c.box.w * c.box.h < a.box.w * a.box.h ? c : a), undefined);
    items.push(item(m, next, 'largestGap', severity,
      `${px(run)}px empty between ${nameOf(above)} and ${nameOf(next)} (at most ${LARGEST_GAP_MAX}px)${hider ? `; ${nameOf(hider)} is stretched over ${px(overlap(hider))}px of it` : ''}`, { px: px(run) }));
  }
  return items;
}

/**
 * Panels (own background or border) taller than 200px whose content covers under 55% of their inner height, or leaves
 * an empty run inside over 120px: a tall card around two lines of text (vb4 P1.2). Error on generation, warning on edits.
 */
export function checkHollowPanels(m: PageMeasurement, mode: CheckMode, pageBg?: string | null): CheckItem[] {
  const model = pageModel(m, pageBg);
  const items: CheckItem[] = [];
  for (const p of model.panels) {
    if (p.box.h <= PANEL_MIN_H) continue;
    const top = p.box.y + (p.inset?.top ?? 0), low = bottom(p) - (p.inset?.bottom ?? 0);
    const inner = low - top;
    if (inner <= 0) continue;
    // Cards inside the panel cover it whatever their height: a hollow card is reported on its own, not again on its parent.
    const inside = [...model.content, ...model.panels].filter((n) => n !== p && model.within(n, p))
      .map((n) => ({ y0: Math.max(top, n.box.y), y1: Math.min(low, bottom(n)) })).filter((r) => r.y1 > r.y0)
      .sort((a, b) => a.y0 - b.y0);
    let covered = 0, run = 0, reach = top;
    for (const r of inside) {
      if (r.y0 > reach) run = Math.max(run, r.y0 - reach);
      if (r.y1 > reach) { covered += r.y1 - Math.max(r.y0, reach); reach = r.y1; }
    }
    run = Math.max(run, low - reach);
    const cover = covered / inner;
    if (cover >= HOLLOW_MIN_COVER && px(run) <= HOLLOW_MAX_RUN) continue;
    const percent = Math.round(cover * 100);
    items.push(item(m, p, 'hollowPanel', mode === 'generation' ? 'error' : 'warning',
      `${nameOf(p)} is ${px(p.box.h)}px tall but its content covers ${percent}% of it, with ${px(run)}px empty inside: shrink the panel or enlarge its content`,
      { px: px(run), percent }));
  }
  return items;
}

/**
 * Bars or strokes that stand where writing should be (measured as `bareLines`): in the paid runs of 2026-12-24 most
 * documents were drawn like this and said nothing. Three lines or more: two may be an equals sign. Error on generation,
 * warning on edits, where the user may never have asked about the drawing.
 */
export function checkBareLines(m: PageMeasurement, mode: CheckMode): CheckItem[] {
  const lines = m.bareLines ?? [];
  const count = lines.reduce((a, l) => a + l.count, 0);
  if (count < BARE_LINES_MIN) return [];
  const some = lines.slice(0, 4).map((l) => l.id).join(', ');
  const { id } = lines[0]!;
  return [{
    check: 'bareLines', severity: mode === 'generation' ? 'error' : 'warning', pageId: m.pageId, nodeId: id, nodeName: m.nodes.find((n) => n.id === id)?.name ?? `drawing ${id}`,
    message: `${count} bare lines stand where a reader expects writing (${some}${lines.length > 4 ? ` and ${lines.length - 4} more` : ''}): a document nobody wrote says nothing`,
  }];
}

/** Laid-out groups do not cross each other. Free (absolutely placed) parts may sit over a group on purpose. */
export function checkGroupOverlap(m: PageMeasurement): CheckItem[] {
  const groups = topLevelGroups(m).filter((g) => !g.free);
  const items: CheckItem[] = [];
  for (let i = 0; i < groups.length; i++) {
    for (let j = i + 1; j < groups.length; j++) {
      const a = groups[i]!, b = groups[j]!;
      const w = Math.min(a.box.x + a.box.w, b.box.x + b.box.w) - Math.max(a.box.x, b.box.x);
      const h = Math.min(bottom(a), bottom(b)) - Math.max(a.box.y, b.box.y);
      if (px(w) < 2 || px(h) < 2) continue;
      const [upper, lower] = a.box.y <= b.box.y ? [a, b] : [b, a];
      items.push(item(m, lower, 'groupOverlap', 'error', `${nameOf(lower)} overlaps ${nameOf(upper)} by ${px(Math.min(w, h))}px`, { px: px(Math.min(w, h)) }));
    }
  }
  return items;
}

/** The headline is at least 2.5× the largest body text. A warning. */
export function checkTypeRatio(m: PageMeasurement): CheckItem[] {
  const sized = (role: string) => m.nodes.filter((n) => n.kind === 'text' && n.role === role && n.fontSizePx !== undefined);
  const headlines = sized('headline');
  const bodies = sized('body');
  if (!headlines.length || !bodies.length) return [];
  const h = headlines.reduce((a, c) => (c.fontSizePx! > a.fontSizePx! ? c : a));
  const body = Math.max(...bodies.map((n) => n.fontSizePx!));
  const ratio = Math.round((h.fontSizePx! / body) * 100) / 100;
  if (ratio >= TYPE_RATIO_MIN - 1e-9) return [];
  return [item(m, h, 'typeRatio', 'warning', `${nameOf(h)} is ${px(h.fontSizePx!)}px, ${ratio}× the ${px(body)}px body text; aim for ${TYPE_RATIO_MIN}×`, { ratio })];
}

const fmtStyle = (size: number, weight: number | undefined) => `${size}px${weight !== undefined ? ` weight ${weight}` : ''}`;

/**
 * Within a page and across a carousel, every text with the same role (headline, title, body, label) has the same font
 * size and weight. The most common size and weight is the reference; each text that differs is an error, or a warning
 * when only the weight differs by one step (700 and 800 at one size look alike; owner's decision, 2026-12-20).
 */
export function checkRoleConsistency(ms: Record<string, PageMeasurement>, design?: Design): CheckItem[] {
  if (!design || design.pages.length < 2) return roleConsistency(ms);
  // A carousel's cover and closing page have layouts of their own; the content pages between them are held to each other
  // (vb4 P7.1). Held to the cover's sizes, a content page could not grow to fill its space (batches v4-p2 and v4-p3).
  const partOf = (i: number) => (i === 0 ? 'cover' : design.pages[i]!.role === 'closing' ? 'closing' : 'content');
  return ['cover', 'content', 'closing'].flatMap((part) =>
    roleConsistency(Object.fromEntries(design.pages.filter((p, i) => partOf(i) === part && ms[p.id]).map((p) => [p.id, ms[p.id]!]))));
}

function roleConsistency(ms: Record<string, PageMeasurement>): CheckItem[] {
  const byRole = new Map<string, { m: PageMeasurement; n: MeasuredNode; key: string }[]>();
  for (const m of Object.values(ms)) {
    for (const n of m.nodes) {
      if (n.kind !== 'text' || n.decoration || !n.role || !(TEXT_ROLES as readonly string[]).includes(n.role) || n.fontSizePx === undefined) continue;
      const list = byRole.get(n.role) ?? [];
      list.push({ m, n, key: fmtStyle(px(n.fontSizePx), n.fontWeight) });
      byRole.set(n.role, list);
    }
  }
  const items: CheckItem[] = [];
  for (const [role, list] of byRole) {
    const tally = new Map<string, number>();
    for (const e of list) tally.set(e.key, (tally.get(e.key) ?? 0) + 1);
    if (tally.size < 2) continue;
    const ref = [...tally.entries()].reduce((a, c) => (c[1] > a[1] ? c : a))[0];
    const like = list.find((e) => e.key === ref)!.n;
    for (const e of list) {
      if (e.key === ref) continue;
      const barely = px(e.n.fontSizePx!) === px(like.fontSizePx!) && Math.abs((e.n.fontWeight ?? 400) - (like.fontWeight ?? 400)) <= 100;
      items.push(item(e.m, e.n, 'roleConsistency', barely ? 'warning' : 'error', `${nameOf(e.n)} (${role}) is ${e.key}; other ${role} texts are ${ref}`, { px: px(e.n.fontSizePx!) }));
    }
  }
  return items;
}

/** Rows under half the page width are cells or chips, not rows. */
const ROW_MIN_SHARE = 0.5;
/** A row is bare when it shows only labels or numbers across less than this share of its width … */
const BARE_SHARE = 0.3;
const CONTENT_ROLES = new Set(['headline', 'title', 'body']);
/** … beside a row of the same list with at least this many characters of text. */
const ROW_TEXT_CHARS = 20;

/**
 * Rows of one list where some hold their text and two or more show only a marker ("Step 1" and then nothing): the page
 * looks unfinished. Error on generation, warning on edits.
 */
export function checkEmptyRows(m: PageMeasurement, mode: CheckMode): CheckItem[] {
  const byParent = new Map<string, MeasuredNode[]>();
  for (const n of m.nodes) if (n.parentId) byParent.set(n.parentId, [...(byParent.get(n.parentId) ?? []), n]);
  const inside = (n: MeasuredNode): MeasuredNode[] => (byParent.get(n.id) ?? []).filter((c) => c.id !== n.id).flatMap((c) => [c, ...inside(c)]);
  const items: CheckItem[] = [];
  for (const siblings of byParent.values()) {
    const rows = siblings.filter((n) => n.kind === 'element' && counts(n) && !n.free && n.box.w >= m.w * ROW_MIN_SHARE);
    if (rows.length < 3) continue;
    const shown = rows.map((row) => {
      const parts = inside(row).filter((n) => counts(n) && (n.kind === 'text' || n.kind === 'icon' || n.kind === 'image'));
      const wide = parts.length ? Math.max(...parts.map((n) => n.box.x + n.box.w)) - Math.min(...parts.map((n) => n.box.x)) : 0;
      return { row, bare: parts.length > 0 && !parts.some((n) => CONTENT_ROLES.has(n.role ?? '')) && wide < row.box.w * BARE_SHARE, chars: Math.max(0, ...parts.map((n) => (n.kind === 'text' ? n.textLength ?? 0 : 0))) };
    });
    const bare = shown.filter((r) => r.bare && r.chars < ROW_TEXT_CHARS);
    if (bare.length < 2 || !shown.some((r) => !r.bare && r.chars >= ROW_TEXT_CHARS)) continue;
    items.push(item(m, bare[0]!.row, 'emptyRows', mode === 'generation' ? 'error' : 'warning',
      `${bare.length} rows show only a marker and no text (${bare.map((r) => nameOf(r.row)).join(', ')}): give the row that has text the space, and show the others as one small progress marker at most`));
  }
  return items;
}

const FOOTER_ROLES = new Set(['brand', 'source']);
const SKIP_KEYS = new Set(['id', 'icon', 'image', 'asset', 'color', 'design', 'palette', 'factId']);
const norm = (t: string) => t.replace(/\s+/g, ' ').trim();

type PageText = { id: string; role?: string; text: string; /** A block's texts one by one. */ pieces?: string[] };

/**
 * Every text written on a page, one entry per part (block data strings included), leaving out decoration and, unless
 * `footer`, the footer and source lines (code draws those). What a reader can see, for must-include, needs `footer`.
 */
export function pageTexts(page: Page, { footer = false }: { footer?: boolean } = {}): PageText[] {
  const out: PageText[] = [];
  const strings = (v: unknown, acc: string[]) => {
    if (typeof v === 'string') acc.push(v);
    else if (Array.isArray(v)) v.forEach((x) => strings(x, acc));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!SKIP_KEYS.has(k)) strings(x, acc);
    return acc;
  };
  const walk = (n: Node) => {
    if (n.role === 'decoration' || (!footer && (n.name === FOOTER_NAME || (n.role && FOOTER_ROLES.has(n.role))))) return;
    if ('runs' in n && Array.isArray(n.runs)) {
      const text = norm(n.runs.map((r) => r.text).join(''));
      if (text) out.push({ id: n.id, ...(n.role ? { role: n.role } : {}), text });
    }
    if ('type' in n && n.type === 'block') {
      const text = norm(strings(n.data, []).join(' '));
      if (text) out.push({ id: n.id, ...(n.role ? { role: n.role } : {}), text, pieces: strings(n.data, []).map(norm).filter(Boolean) });
    }
    if ('children' in n && Array.isArray(n.children)) (n.children as Node[]).forEach(walk);
  };
  walk(page.root);
  return out;
}

const wordsOf = (t: string) => t.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));

/** The words on a page, in order. */
export function designWords(page: Page): string[] {
  return pageTexts(page).flatMap((t) => wordsOf(t.text));
}

/** A headline over 10 words, and a page over the platform's word budget. Warnings; over the budget is an error with `strict`. */
export function checkWordBudget(design: Design, pageId: string, maxWords?: number, strict = false): CheckItem[] {
  const page = design.pages.find((p) => p.id === pageId);
  if (!page) return [];
  const items: CheckItem[] = [];
  const at = (id: string, name: string, message: string, n: number, severity: CheckItem['severity'] = 'warning'): CheckItem =>
    ({ check: 'wordBudget', severity, pageId, nodeId: id, nodeName: name, message, measured: { px: n } });
  for (const t of pageTexts(page)) {
    if (t.role !== 'headline') continue;
    const n = wordsOf(t.text).length;
    if (n > HEADLINE_MAX_WORDS) items.push(at(t.id, 'Headline', `Headline has ${n} words; at most ${HEADLINE_MAX_WORDS}`, n));
  }
  if (maxWords !== undefined) {
    const n = designWords(page).length;
    if (n > maxWords) items.push(at(page.root.id, page.root.name ?? 'Page', `The page has ${n} words; at most ${maxWords} on this platform`, n, strict ? 'error' : 'warning'));
  }
  return items;
}

const fold = (t: string) => norm(t).toLowerCase();

const STOPWORDS = new Set('a an the of to in on at for from by with and or but is are was were be been it its this that these those as than then so your you our we my i me us not no do does dont every each before after up out into over them they their there here all any just will can how what why when who'.split(' '));
/** A text's content words, by their first five letters (so "habit" and "habits" match). */
const contentStems = (t: string) => new Set((fold(t).replace(/['\u2019]/g, '').match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => !STOPWORDS.has(w)).map((w) => w.slice(0, 5)));
/** A text this short (content words) is a label, not a restatement. */
const RESTATE_MIN_WORDS = 3;
/** Share of the smaller word set that the two texts have in common. */
const RESTATE_MIN_SHARE = 0.7;

/**
 * A text other than the headline that says the headline or the core message again in other words (vb4 P2.4): at least
 * 70% of the smaller set of content words shared, both with three or more. A warning: the self-critique and the
 * reviewer decide what to cut.
 */
export function checkRestatesHeadline(design: Design, pageId: string, coreMessage?: string): CheckItem[] {
  const page = design.pages.find((p) => p.id === pageId);
  if (!page) return [];
  const texts = pageTexts(page);
  const refs = [...texts.filter((t) => t.role === 'headline').map((t) => t.text), ...(coreMessage ? [coreMessage] : [])]
    .map(contentStems).filter((r) => r.size >= RESTATE_MIN_WORDS);
  if (!refs.length) return [];
  const items: CheckItem[] = [];
  for (const t of texts) {
    if (t.role === 'headline') continue;
    const said = (t.pieces ?? [t.text]).find((x) => {
      const words = contentStems(x);
      return words.size >= RESTATE_MIN_WORDS && refs.some((r) => shared(words, r) / Math.min(words.size, r.size) >= RESTATE_MIN_SHARE);
    });
    if (!said) continue;
    const node = findNode(page.root, t.id);
    items.push({
      check: 'restatesHeadline', severity: 'warning', pageId, nodeId: t.id, nodeName: node?.name ?? t.id,
      message: `"${said.slice(0, 80)}" says the headline or the core message again: cut it, or make it say something new`,
    });
  }
  return items;
}

/** A short text (a label) used this many times on one page reads as filler interface. */
const REPEATED_LABEL_MIN = 3;
const LABEL_MAX_WORDS = 4;

/** The same short label three or more times on a page ("ACCOUNT", "ACCOUNT", "ACCOUNT"): a warning on its first use (vb4 P2.4). */
export function checkRepeatedLabel(design: Design, pageId: string): CheckItem[] {
  const page = design.pages.find((p) => p.id === pageId);
  if (!page) return [];
  const seen = new Map<string, { id: string; text: string; n: number }>();
  for (const t of pageTexts(page)) {
    if (t.pieces || wordsOf(t.text).length > LABEL_MAX_WORDS || !/\p{L}/u.test(t.text)) continue;
    const key = (fold(t.text).match(/[\p{L}\p{N}]+/gu) ?? []).join(' ');
    const hit = seen.get(key);
    if (hit) hit.n++;
    else seen.set(key, { id: t.id, text: t.text, n: 1 });
  }
  return [...seen.values()].filter((x) => x.n >= REPEATED_LABEL_MIN).map((x) => ({
    check: 'repeatedLabel' as const, severity: 'warning' as const, pageId, nodeId: x.id, nodeName: findNode(page.root, x.id)?.name ?? x.id,
    message: `The label "${x.text}" appears ${x.n} times on this page: say it once, or give each its own words`,
  }));
}

function findNode(n: Node, id: string): Node | undefined {
  if (n.id === id) return n;
  if ('children' in n && Array.isArray(n.children)) for (const c of n.children as Node[]) { const hit = findNode(c, id); if (hit) return hit; }
  return undefined;
}

const wordSet = (t: string) => new Set(fold(t).match(/[\p{L}\p{N}]+/gu) ?? []);
const shared = (a: Set<string>, b: Set<string>) => [...a].filter((w) => b.has(w)).length;

/** A carousel's page plan: what each page is about, in page order. `items` are the brief's items. */
export type PagePlan = { pages: { message: string }[]; items?: string[] };

/** The page of the plan a term belongs to: its message holds the term, else it shares the most words with the term's item. */
function planIndex(term: string, plan: PagePlan): number {
  const direct = plan.pages.findIndex((p) => fold(p.message).includes(fold(term)));
  if (direct >= 0) return direct;
  const about = wordSet(plan.items?.find((x) => fold(x).includes(fold(term))) ?? term);
  const scores = plan.pages.map((p) => shared(about, wordSet(p.message)));
  const best = Math.max(0, ...scores);
  return best >= 2 ? scores.indexOf(best) : -1;
}

/**
 * Every must-include term (an exact number or term from the brief) appears in the design's text. Errors. On a carousel
 * the error is on the page whose message the term belongs to. While only the cover exists it is held to its own
 * message's terms: asking for all of them put the whole list on the cover, and then on every page (live run 2026-12-20).
 */
export function checkMustInclude(design: Design, terms: string[], plan?: PagePlan): CheckItem[] {
  const first = design.pages[0];
  if (!first || !terms.length) return [];
  // Everything a reader sees counts, the source line and the footer too: a source shown there is on the page.
  const text = fold(design.pages.flatMap((p) => pageTexts(p, { footer: true }).map((t) => t.text)).join(' \n '));
  const building = plan && design.pages.length < plan.pages.length;
  return terms.filter((t) => fold(t) && !text.includes(fold(t))).flatMap((t) => {
    const at = plan ? planIndex(t, plan) : 0;
    if (building && (at < 0 || at >= design.pages.length)) return [];
    const page = design.pages[at] ?? first;
    return [{
      check: 'mustInclude' as const, severity: 'error' as const, pageId: page.id, nodeId: page.root.id, nodeName: page.root.name ?? 'Page',
      message: `Must-include "${norm(t)}" is not on the page`,
    }];
  });
}

/** Texts shorter than this are markers, labels and navigation: they may return on every page. */
const REPEAT_MIN_WORDS = 4;
/** Two texts are the same when this share of their words is. */
const SAME_WORDS = 0.7;

/**
 * Carousel pages that tell the same thing again: a page that repeats two or more texts of an earlier page, at least
 * half of what that page says. A cover that lists every step may be followed by a page per step.
 */
export function checkPageRepeats(design: Design, mode: CheckMode): CheckItem[] {
  const said = design.pages.map((p) => pageTexts(p).filter((t) => t.role !== 'label')
    .flatMap((t) => t.pieces ?? [t.text]).filter((t) => wordsOf(t).length >= REPEAT_MIN_WORDS).map((text) => ({ text, words: wordSet(text) })));
  const same = (a: Set<string>, b: Set<string>) => { const n = shared(a, b); return n / (a.size + b.size - n) >= SAME_WORDS; };
  return design.pages.flatMap((page, i) => {
    for (let j = 0; j < i; j++) {
      const again = said[j]!.filter((x) => said[i]!.some((y) => same(x.words, y.words)));
      if (again.length < 2 || again.length < said[j]!.length / 2) continue;
      return [{
        check: 'pageRepeat' as const, severity: mode === 'generation' ? 'error' as const : 'warning' as const,
        pageId: page.id, nodeId: page.root.id, nodeName: page.root.name ?? 'Page',
        message: `This page repeats ${again.length} texts of page ${j + 1} (such as "${again[0]!.text.slice(0, 60)}"): show only this page's own message, larger`,
        measured: { percent: Math.round((again.length / said[j]!.length) * 100) },
      }];
    }
    return [];
  });
}

/** Text with the role `body` under the platform's smallest body size (vb4 P7.3). The 22px floor for every text is checkTextSize. */
export function checkBodySize(m: PageMeasurement, minBody: number): CheckItem[] {
  return m.nodes.filter((n) => n.kind === 'text' && n.role === 'body' && !n.decoration && n.fontSizePx !== undefined && n.fontSizePx < minBody - 0.05 && n.fontSizePx >= MIN_BODY_PX - 0.05)
    .map((n) => item(m, n, 'textSize', 'error', `${nameOf(n)} is body text at ${px(n.fontSizePx!)}px; on this platform body text is at least ${minBody}px`, { px: px(n.fontSizePx!) }));
}

/** An item is on the cover when this share of its words is; items shorter than COVER_ITEM_MIN_WORDS are names, which may tease. */
const COVER_ITEM_SHARE = 0.6;
const COVER_ITEM_MIN_WORDS = 3;

/**
 * A carousel's cover carries the hook, not the items (vb4 P7.1): with two or more of them on it there is no reason to
 * swipe (the owner's notes on v4-p2 and v4-p3). Error on generation, warning on edits.
 */
export function checkCoverItems(design: Design, items: string[], mode: CheckMode): CheckItem[] {
  const cover = design.pages[0];
  if (!cover || design.format.kind !== 'carousel') return [];
  const said = new Set(pageTexts(cover).flatMap((t) => [...contentStems(t.text)]));
  const shown = items.map((text) => ({ text, words: contentStems(text) }))
    .filter((x) => x.words.size >= COVER_ITEM_MIN_WORDS && shared(x.words, said) / x.words.size >= COVER_ITEM_SHARE);
  if (shown.length < 2) return [];
  return [{
    check: 'coverItems', severity: mode === 'generation' ? 'error' : 'warning', pageId: cover.id, nodeId: cover.root.id, nodeName: cover.root.name ?? 'Page',
    message: `The cover gives away ${shown.length} of the ${items.length} items (such as "${shown[0]!.text.slice(0, 60)}"): keep only the hook and its visual, larger; each item has its own page`,
  }];
}

/** The page-level composition checks: overlap, fill, gaps, hollow panels, type ratio, word budget, restating the headline, repeated labels. */
export function runCompositionChecks(design: Design, pageId: string, m: PageMeasurement, opts: CompositionOpts): CheckItem[] {
  const page = design.pages.find((p) => p.id === pageId);
  const space: SpaceOpts = {
    layout: opts.layout, pageBg: page ? pageColor(design, page) : null,
    ...(opts.fillMaxGap !== undefined ? { fillMaxGap: opts.fillMaxGap } : {}), ...(opts.balancedFill ? { balancedFill: true } : {}),
  };
  return [
    ...checkGroupOverlap(m),
    ...checkFill(m, opts.mode, space),
    ...checkLargestGap(m, opts.mode, space),
    ...checkHollowPanels(m, opts.mode, space.pageBg),
    ...checkBareLines(m, opts.mode),
    ...checkEmptyRows(m, opts.mode),
    ...checkTypeRatio(m),
    ...checkWordBudget(design, pageId, opts.maxWords, opts.strictWords === true && opts.mode === 'generation'),
    ...(opts.minBody !== undefined && opts.mode === 'generation' ? checkBodySize(m, opts.minBody) : []),
    ...checkRestatesHeadline(design, pageId, opts.coreMessage),
    ...checkRepeatedLabel(design, pageId),
  ];
}
