import type { Operation } from '@vb/schema';

export type Style = Record<string, string | undefined>;
export type Dir = 'row' | 'column';
export type Align = 'start' | 'center' | 'end';
export type Layout = { flex: boolean; dir: Dir; h: Align; v: Align };

const set = (id: string, prop: string, value: string | undefined): Operation => ({ op: 'set', id, path: `style.${prop}`, value });

const toAlign = (v: string | undefined): Align => (v === 'center' ? 'center' : v === 'flex-end' || v === 'end' ? 'end' : 'start');
const toCss: Record<Align, string> = { start: 'flex-start', center: 'center', end: 'flex-end' };

/** How a part lays out its children. `computedDisplay` is what the browser drew (the style may inherit nothing). */
export function readLayout(style: Style, computedDisplay: string): Layout {
  const flex = (style.display ?? computedDisplay) === 'flex';
  const dir: Dir = flex ? (style['flex-direction'] === 'column' ? 'column' : 'row') : 'column';
  const main = toAlign(style['justify-content']);
  const cross = toAlign(style['align-items']);
  return dir === 'column' ? { flex, dir, h: cross, v: main } : { flex, dir, h: main, v: cross };
}

/** A block container becomes a flex column, so its parts stay stacked as they were. */
function ensureFlex(id: string, style: Style, computedDisplay: string, dir?: Dir): Operation[] {
  if (readLayout(style, computedDisplay).flex) return [];
  return [set(id, 'display', 'flex'), set(id, 'flex-direction', dir ?? 'column')];
}

/** Aligns a part's children horizontally or vertically, whichever way they flow. */
export function alignOps(id: string, style: Style, computedDisplay: string, axis: 'h' | 'v', value: Align): Operation[] {
  const pre = ensureFlex(id, style, computedDisplay);
  const dir = pre.length ? 'column' : readLayout(style, computedDisplay).dir;
  const mainAxis = dir === 'column' ? 'v' : 'h';
  return [...pre, set(id, axis === mainAxis ? 'justify-content' : 'align-items', toCss[value])];
}

/** Stacks the children (column) or lines them up (row). */
export function directionOps(id: string, style: Style, computedDisplay: string, dir: Dir): Operation[] {
  const pre = ensureFlex(id, style, computedDisplay, dir);
  return pre.length ? pre : [set(id, 'flex-direction', dir)];
}

/** A solid border of `width` px (the colour defaults to $ink); 0 removes it. */
export function borderOps(id: string, style: Style, width: number): Operation[] {
  if (width <= 0) return ['border-width', 'border-style', 'border-color'].map((p) => set(id, p, undefined));
  const ops = [set(id, 'border-width', `${width}px`)];
  if (style['border-style'] !== 'solid') ops.push(set(id, 'border-style', 'solid'));
  if (!style['border-color']) ops.push(set(id, 'border-color', '$ink'));
  return ops;
}

/** A px length from a style value, or `fallback`. */
export const px = (v: string | undefined, fallback = 0) => {
  const n = Number.parseFloat(v ?? '');
  return Number.isFinite(n) ? n : fallback;
};
