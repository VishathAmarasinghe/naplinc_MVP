import { ALL_BLOCK_NAMES, ICON_SIZE_RANGE, type BlockName, type BlockNode, type ElementNode, type IconNode, type ImageNode, type LostItem } from '@vb/schema';
import { attr, type P5Element } from './parse.ts';
import { parseStyle } from './styleParse.ts';

/** The icon for a meaning, or several candidates, best first. */
export type IconSearch = (q: string) => string | readonly string[] | null;

/**
 * Icon choice for one page (vb4 P3.1): each meaning gets its first candidate that no other meaning on the page has
 * taken; the same meaning is the same icon every time (a row of ticks stays a row of ticks). When every candidate is
 * taken, the best one is used again. Baseline and conversion walk the page in the same order, so they choose alike.
 */
export function pageIcons(search: IconSearch): (q: string) => string | null {
  const byMeaning = new Map<string, string | null>();
  const taken = new Set<string>();
  return (q) => {
    const key = q.trim().toLowerCase().replace(/\s+/g, ' ');
    const before = byMeaning.get(key);
    if (before !== undefined) return before;
    const found = search(q);
    const candidates = found === null ? [] : typeof found === 'string' ? [found] : found;
    const icon = candidates.find((c) => !taken.has(c)) ?? candidates[0] ?? null;
    if (icon) taken.add(icon);
    byMeaning.set(key, icon);
    return icon;
  };
}

/** Block data with every icon name that does not exist replaced by the best icon for its words (models invent names such as "tabler:layers"). */
export function withRealIcons(data: unknown, search: IconSearch): unknown {
  if (Array.isArray(data)) return data.map((x) => withRealIcons(x, search));
  if (!data || typeof data !== 'object') return data;
  const best = (q: string) => { const r = search(q); return typeof r === 'string' ? r : r?.[0] ?? null; };
  return Object.fromEntries(Object.entries(data).map(([k, v]) => {
    if (k !== 'icon' || typeof v !== 'string' || v.trim() === '') return [k, withRealIcons(v, search)];
    if (best(v) === v) return [k, v];
    return [k, best(v.replace(/^tabler:/, '').replace(/-/g, ' ')) ?? v];
  }));
}

export type PlaceholderOpts = {
  id: string; iconSearch: (q: string) => string | null; assetIds: Set<string>; where: string;
};

/** `var(--x)` → `$x` anywhere in a CSS value. */
export const tokenise = (v: string) => v.replace(/var\(\s*--([a-z][a-z0-9-]*)\s*\)/gi, (_, n: string) => `$${n}`);

const px = (v: string | undefined) => {
  const m = v?.trim().match(/^(\d+(?:\.\d+)?)px$/);
  return m ? Number(m[1]) : null;
};
const colorOf = (v: string | undefined) => {
  const t = v ? tokenise(v.trim()) : '';
  return /^#[0-9a-fA-F]{6}$/.test(t) || /^\$[a-z][a-z0-9-]*$/.test(t) ? t : null;
};
const DEFAULT_FRAME = { w: 952, h: 500 };
const DEFAULT_ICON_PX = 48;
/** An icon's size: its font-size, else the width or height a model may set instead, within ICON_SIZE_RANGE. */
const iconSize = (style: Record<string, string>) => {
  const asked = px(style['font-size']) ?? px(style['width']) ?? px(style['height']) ?? DEFAULT_ICON_PX;
  return Math.min(ICON_SIZE_RANGE[1], Math.max(ICON_SIZE_RANGE[0], asked));
};

/** Where an element sits in its parent, as opposed to how it looks. */
const PLACING = /^(position|inset|left|top|right|bottom|z-index|margin(-.+)?|transform|align-self|justify-self|place-self|order|grid-(area|column|row)(-.+)?|opacity)$/;

/**
 * The style of the box a placeholder is put in when the model placed it (vb4 P3.3): a picture, icon or block node has no
 * CSS of its own, so `position:absolute;left:64px;top:320px` was dropped and the picture was drawn at the page's corner,
 * over the headline (batch v4-p3, all 4 pictures). Null when the element only follows the flow.
 */
export function placingStyle(el: P5Element, node: { type?: string; frame?: { w: number }; size?: number }): Record<string, string> | null {
  const style = parseStyle(attr(el, 'style') ?? '');
  const placed = [...style].filter(([k, v]) => PLACING.test(k) && !(k === 'position' && /^(static|relative)$/.test(v.trim())));
  if (!placed.length) return null;
  const own = Object.fromEntries(style);
  const width = node.type === 'image' ? `${node.frame!.w}px` : node.type === 'icon' ? `${node.size}px` : own['width'];
  return {
    ...(own['position']?.trim() === 'relative' ? { position: 'relative' } : {}),
    ...Object.fromEntries(placed.map(([k, v]) => [k, tokenise(v)])),
    ...(width ? { width } : {}), ...(node.type === 'block' && own['height'] ? { height: own['height'] } : {}),
  };
}

export const isPlaceholder = (el: P5Element) => ['data-image', 'data-icon', 'data-block'].some((a) => attr(el, a) !== undefined);

/**
 * The typed node a placeholder element stands for (image, icon, block), or a panel div when it cannot be resolved
 * (with a `placeholder` lost item). Null when the element is not a placeholder. Shared by toDesignPage and hydrateBaseline.
 */
export function placeholderToNode(el: P5Element, opts: PlaceholderOpts): { node: ImageNode | IconNode | BlockNode | ElementNode; lost?: LostItem } | null {
  if (!isPlaceholder(el)) return null;
  const style = Object.fromEntries(parseStyle(attr(el, 'style') ?? ''));
  const name = attr(el, 'data-name');
  const base = { id: opts.id, ...(name ? { name } : {}) };
  const image = attr(el, 'data-image');
  if (image !== undefined) {
    const w = px(style['width']) ?? DEFAULT_FRAME.w;
    const h = px(style['height']) ?? DEFAULT_FRAME.h;
    if (!opts.assetIds.has(image)) {
      const panel: ElementNode = { ...base, tag: 'div', style: { ...Object.fromEntries(Object.entries(style).map(([k, v]) => [k, tokenise(v)])), width: style['width'] ?? `${w}px`, height: style['height'] ?? `${h}px`, background: '$panel' } };
      return { node: panel, lost: { kind: 'placeholder', what: `data-image="${image}"`, where: opts.where, reason: 'unknown image asset; drawn as an empty panel' } };
    }
    const r = style['border-radius']?.trim() ?? '0';
    const shape = r.endsWith('%') && parseFloat(r) >= 50 ? 'oval' : parseFloat(r) > 0 ? 'rounded' : 'rect';
    const [fx, fy] = (attr(el, 'data-focus') ?? '').split(',').map((x) => Number(x.trim()));
    const clamp = (v: number | undefined) => (v !== undefined && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5);
    return { node: { ...base, type: 'image', asset: image, frame: { w, h, shape }, focus: { x: clamp(fx), y: clamp(fy) }, zoom: 1 } };
  }
  const icon = attr(el, 'data-icon');
  if (icon !== undefined) {
    const hit = opts.iconSearch(icon);
    const node: IconNode = { ...base, type: 'icon', icon: (hit ?? 'tabler:circle') as IconNode['icon'], size: iconSize(style), color: (colorOf(style['color']) ?? '$ink') as IconNode['color'] };
    return hit ? { node } : { node, lost: { kind: 'placeholder', what: `data-icon="${icon}"`, where: opts.where, reason: 'no icon found for this meaning; a circle stands in' } };
  }
  const raw = attr(el, 'data-block') ?? '';
  type BlockJson = { block?: unknown; design?: unknown; palette?: unknown; data?: unknown };
  let o: BlockJson | null;
  try { o = JSON.parse(raw) as BlockJson | null; } catch { o = null; }
  if (!o || typeof o !== 'object' || !(ALL_BLOCK_NAMES as readonly string[]).includes(String(o.block)) || typeof o.design !== 'string') {
    const panel: ElementNode = { ...base, tag: 'div', style: { height: '200px', background: '$panel' } };
    return { node: panel, lost: { kind: 'placeholder', what: 'data-block', where: opts.where, reason: 'block JSON is invalid or names an unknown block' } };
  }
  const node = { ...base, type: 'block' as const, block: o.block as BlockName, design: o.design, ...(typeof o.palette === 'string' ? { palette: o.palette } : {}), data: withRealIcons(o.data, opts.iconSearch) };
  return { node: node as BlockNode };
}
