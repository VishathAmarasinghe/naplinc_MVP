import { BLOCK_NAMES, type BlockName, type BlockNode, type ElementNode, type IconNode, type ImageNode, type LostItem } from '@vb/schema';
import { attr, type P5Element } from './parse.ts';
import { parseStyle } from './styleParse.ts';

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
    const node: IconNode = { ...base, type: 'icon', icon: (hit ?? 'tabler:circle') as IconNode['icon'], size: px(style['font-size']) ?? DEFAULT_ICON_PX, color: (colorOf(style['color']) ?? '$ink') as IconNode['color'] };
    return hit ? { node } : { node, lost: { kind: 'placeholder', what: `data-icon="${icon}"`, where: opts.where, reason: 'no icon found for this meaning; a circle stands in' } };
  }
  const raw = attr(el, 'data-block') ?? '';
  type BlockJson = { block?: unknown; design?: unknown; palette?: unknown; data?: unknown };
  let o: BlockJson | null;
  try { o = JSON.parse(raw) as BlockJson | null; } catch { o = null; }
  if (!o || typeof o !== 'object' || !(BLOCK_NAMES as readonly string[]).includes(String(o.block)) || typeof o.design !== 'string') {
    const panel: ElementNode = { ...base, tag: 'div', style: { height: '200px', background: '$panel' } };
    return { node: panel, lost: { kind: 'placeholder', what: 'data-block', where: opts.where, reason: 'block JSON is invalid or names an unknown block' } };
  }
  const node = { ...base, type: 'block' as const, block: o.block as BlockName, design: o.design, ...(typeof o.palette === 'string' ? { palette: o.palette } : {}), data: o.data };
  return { node: node as BlockNode };
}
