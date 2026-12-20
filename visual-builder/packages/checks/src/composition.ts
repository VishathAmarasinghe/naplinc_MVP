import {
  BIG_STATEMENT_BALANCE, FILL_MAX_GAP, FOOTER_NAME, HEADLINE_MAX_WORDS, LARGEST_GAP_MAX, TEXT_ROLES, TYPE_RATIO_MIN, USABLE_AREA,
  type CheckItem, type Design, type MeasuredNode, type Node, type Page, type PageMeasurement,
} from '@vb/schema';

/**
 * Composition checks (SYSTEM-CHANGES §4): fill, balance and the type system, measured on the rendered page. They catch
 * what the vision review is weakest at: content that stops early, a band of empty space, sizes that drift.
 */

export type CheckMode = 'generation' | 'edit';
export type CompositionOpts = {
  /** Fill is an error on generation and a warning on edits (the user may want the space). */
  mode: CheckMode;
  /** The concept's archetype: `big-statement` balances the space around the statement instead of capping gaps. */
  archetype?: string;
  /** Words per page allowed on the platform (platforms.json maxWords). */
  maxWords?: number;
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

/** The lowest group ends at y ≥ 1206 − 96. Error on generation, warning on edits. */
export function checkFill(m: PageMeasurement, mode: CheckMode): CheckItem[] {
  const groups = topLevelGroups(m);
  if (!groups.length) return [];
  const lowest = groups.reduce((a, c) => (bottom(c) > bottom(a) ? c : a));
  const empty = USABLE_AREA.bottom - bottom(lowest);
  if (px(empty) <= FILL_MAX_GAP) return [];
  return [item(m, lowest, 'fill', mode === 'generation' ? 'error' : 'warning',
    `Content ends at y ${px(bottom(lowest))}; ${px(empty)}px of the usable area is empty above the footer (at most ${FILL_MAX_GAP}px)`, { px: px(empty) })];
}

/** The statement of a big-statement page: the group holding a headline, else the tallest group. */
function statementOf(m: PageMeasurement, groups: MeasuredNode[]): MeasuredNode {
  const headline = m.nodes.find((n) => n.role === 'headline');
  const holds = (g: MeasuredNode, n: MeasuredNode) => {
    for (let cur: MeasuredNode | undefined = n; cur; cur = m.nodes.find((x) => x.id === cur!.parentId)) if (cur.id === g.id) return true;
    return false;
  };
  return (headline && groups.find((g) => holds(g, headline))) ?? groups.reduce((a, c) => (c.box.h > a.box.h ? c : a));
}

/**
 * The largest vertical gap between consecutive groups is at most 96px. A big statement may have more space around it,
 * as long as the space above and below differ by at most 25%. With no gap over the cap there is nothing to balance: a
 * statement at the top of a filled page is fine.
 */
export function checkLargestGap(m: PageMeasurement, archetype?: string): CheckItem[] {
  const groups = [...topLevelGroups(m)].sort((a, b) => a.box.y - b.box.y);
  if (!groups.length) return [];
  const items: CheckItem[] = [];
  const statement = archetype === 'big-statement' ? statementOf(m, groups) : null;
  if (statement) {
    const above = statement.box.y - Math.max(USABLE_AREA.top, ...groups.filter((g) => g !== statement && bottom(g) <= statement.box.y).map(bottom));
    const below = Math.min(USABLE_AREA.bottom, ...groups.filter((g) => g !== statement && g.box.y >= bottom(statement)).map((g) => g.box.y)) - bottom(statement);
    const diff = Math.abs(above - below);
    if (px(Math.max(above, below)) > LARGEST_GAP_MAX && diff > BIG_STATEMENT_BALANCE * Math.max(above, below)) {
      items.push(item(m, statement, 'largestGap', 'error',
        `${nameOf(statement)} has ${px(above)}px above and ${px(below)}px below; on a big statement they may differ by at most ${BIG_STATEMENT_BALANCE * 100}%`, { px: px(diff) }));
    }
  }
  let prev = groups[0]!;
  let reach = bottom(prev);
  for (const g of groups.slice(1)) {
    const gap = g.box.y - reach;
    const touchesStatement = statement && (g === statement || prev === statement);
    if (px(gap) > LARGEST_GAP_MAX && !touchesStatement) {
      items.push(item(m, g, 'largestGap', 'error', `${px(gap)}px empty between ${nameOf(prev)} and ${nameOf(g)} (at most ${LARGEST_GAP_MAX}px)`, { px: px(gap) }));
    }
    if (bottom(g) >= reach) { reach = bottom(g); prev = g; }
  }
  return items;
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
export function checkRoleConsistency(ms: Record<string, PageMeasurement>): CheckItem[] {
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

const FOOTER_ROLES = new Set(['brand', 'source']);
const SKIP_KEYS = new Set(['id', 'icon', 'image', 'asset', 'color', 'design', 'palette', 'factId']);
const norm = (t: string) => t.replace(/\s+/g, ' ').trim();

/** Every text written on a page, one entry per part (block data strings included), leaving out the footer. */
export function pageTexts(page: Page): { id: string; role?: string; text: string }[] {
  const out: { id: string; role?: string; text: string }[] = [];
  const strings = (v: unknown, acc: string[]) => {
    if (typeof v === 'string') acc.push(v);
    else if (Array.isArray(v)) v.forEach((x) => strings(x, acc));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!SKIP_KEYS.has(k)) strings(x, acc);
    return acc;
  };
  const walk = (n: Node) => {
    if (n.name === FOOTER_NAME || (n.role && FOOTER_ROLES.has(n.role)) || n.role === 'decoration') return;
    if ('runs' in n && Array.isArray(n.runs)) {
      const text = norm(n.runs.map((r) => r.text).join(''));
      if (text) out.push({ id: n.id, ...(n.role ? { role: n.role } : {}), text });
    }
    if ('type' in n && n.type === 'block') {
      const text = norm(strings(n.data, []).join(' '));
      if (text) out.push({ id: n.id, ...(n.role ? { role: n.role } : {}), text });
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

/** A headline over 10 words, and a page over the platform's word budget. Warnings. */
export function checkWordBudget(design: Design, pageId: string, maxWords?: number): CheckItem[] {
  const page = design.pages.find((p) => p.id === pageId);
  if (!page) return [];
  const items: CheckItem[] = [];
  const at = (id: string, name: string, message: string, n: number): CheckItem =>
    ({ check: 'wordBudget', severity: 'warning', pageId, nodeId: id, nodeName: name, message, measured: { px: n } });
  for (const t of pageTexts(page)) {
    if (t.role !== 'headline') continue;
    const n = wordsOf(t.text).length;
    if (n > HEADLINE_MAX_WORDS) items.push(at(t.id, 'Headline', `Headline has ${n} words; at most ${HEADLINE_MAX_WORDS}`, n));
  }
  if (maxWords !== undefined) {
    const n = designWords(page).length;
    if (n > maxWords) items.push(at(page.root.id, page.root.name ?? 'Page', `The page has ${n} words; at most ${maxWords} on this platform`, n));
  }
  return items;
}

const fold = (t: string) => norm(t).toLowerCase();

/** Every must-include term (an exact number or term from the brief) appears in the design's text. Errors. */
export function checkMustInclude(design: Design, terms: string[]): CheckItem[] {
  const first = design.pages[0];
  if (!first || !terms.length) return [];
  const text = fold(design.pages.flatMap((p) => pageTexts(p).map((t) => t.text)).join(' \n '));
  return terms.filter((t) => fold(t) && !text.includes(fold(t))).map((t) => ({
    check: 'mustInclude' as const, severity: 'error' as const, pageId: first.id, nodeId: first.root.id, nodeName: first.root.name ?? 'Page',
    message: `Must-include "${norm(t)}" is not on the page`,
  }));
}

/** The page-level composition checks: overlap, fill, gaps, type ratio, word budget. */
export function runCompositionChecks(design: Design, pageId: string, m: PageMeasurement, opts: CompositionOpts): CheckItem[] {
  return [
    ...checkGroupOverlap(m),
    ...checkFill(m, opts.mode),
    ...checkLargestGap(m, opts.archetype),
    ...checkTypeRatio(m),
    ...checkWordBudget(design, pageId, opts.maxWords),
  ];
}
