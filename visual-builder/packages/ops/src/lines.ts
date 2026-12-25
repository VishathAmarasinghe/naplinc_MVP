import { dashesOf, lineStyleOf, type LineEnd, type LineLook, type Node, type ElementNode, type Operation } from '@vb/schema';
import { deepEqual } from './inverse.ts';
import { isElement } from './tree.ts';

/** Straight lines: a drawing whose line runs over its whole width, with its ends pinned to both sides. So it gets longer without anything being stretched. */

const HEIGHT = 40;
const r = (v: number) => String(Math.round(v * 10) / 10 + 0);

export const isLine = (n: Node | null | undefined): n is ElementNode => {
  const first = n && isElement(n) && n.tag === 'svg' ? n.children?.[0] : undefined;
  return !!first && isElement(first) && first.tag === 'line' && first.attrs?.x2 === '100%';
};

function endDrawing(id: string, kind: LineEnd, side: 'start' | 'end', width: number, color: string): ElementNode {
  const dir = side === 'start' ? 1 : -1;
  const [arm, dot, half] = [6 + width * 2, 4 + width * 1.2, 4 + width];
  const d = kind === 'arrow' ? `M${r(arm * dir)} ${r(-arm * 0.85)}L0 0L${r(arm * dir)} ${r(arm * 0.85)}`
    : kind === 'dot' ? `M${r(-dot)} 0a${r(dot)} ${r(dot)} 0 1 1 ${r(2 * dot)} 0a${r(dot)} ${r(dot)} 0 1 1 ${r(-2 * dot)} 0Z`
      : `M${r(-half)} ${r(-half)}H${r(half)}V${r(half)}H${r(-half)}Z`;
  return {
    id, tag: 'svg', attrs: { x: side === 'start' ? '0' : '100%', y: String(HEIGHT / 2) }, style: { overflow: 'visible' },
    children: [{ id: `${id}n1`, tag: 'path', attrs: { d, ...(kind === 'arrow' ? { fill: 'none', stroke: color, 'stroke-width': r(width), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } : { fill: color }) } }],
  };
}

function lineChildren(id: string, look: LineLook, color: string): ElementNode[] {
  const dashes = dashesOf(look.style, look.width);
  return [
    { id: `${id}n1`, tag: 'line', attrs: { x1: '0', y1: String(HEIGHT / 2), x2: '100%', y2: String(HEIGHT / 2), fill: 'none', stroke: color, 'stroke-width': r(look.width), 'stroke-linecap': 'round', ...(dashes ? { 'stroke-dasharray': dashes } : {}) } },
    ...(look.start ? [endDrawing(`${id}n2`, look.start, 'start', look.width, color)] : []),
    ...(look.end ? [endDrawing(`${id}n3`, look.end, 'end', look.width, color)] : []),
  ];
}

export function lineNode(name: string, look: LineLook, id: string, box: { x: number; y: number; w: number }, color: string): ElementNode {
  return {
    id, tag: 'svg', name, attrs: { viewBox: `0 0 ${box.w} ${HEIGHT}` },
    style: { position: 'absolute', left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${HEIGHT}px`, overflow: 'visible' },
    children: lineChildren(id, look, color),
  };
}

export function lineLook(n: Node): LineLook | null {
  if (!isLine(n)) return null;
  const line = n.children![0] as ElementNode;
  const end = (side: 'start' | 'end'): LineEnd | null => {
    const at = (n.children ?? []).find((c): c is ElementNode => isElement(c) && c.tag === 'svg' && (c.attrs?.x === '100%') === (side === 'end'));
    const path = at?.children?.[0] as ElementNode | undefined;
    if (!path) return null;
    return path.attrs?.fill === 'none' ? 'arrow' : /a/.test(path.attrs?.d ?? '') ? 'dot' : 'square';
  };
  return { width: parseFloat(line.attrs?.['stroke-width'] ?? '') || 6, style: lineStyleOf(line.attrs?.['stroke-dasharray']), start: end('start'), end: end('end') };
}

/** Another look for a line that is there; its colour stays. */
export function lineOps(n: Node, change: Partial<LineLook>): Operation[] {
  const now = lineLook(n);
  if (!now || !isLine(n)) return [];
  const old = (n.children ?? []) as ElementNode[];
  const line = old[0]!;
  const sides = { start: old.find((c) => c.tag === 'svg' && c.attrs?.x !== '100%'), end: old.find((c) => c.tag === 'svg' && c.attrs?.x === '100%') };
  const look = { ...now, ...change };
  const [main, ...ends] = lineChildren(n.id, look, line.attrs?.stroke ?? '$ink') as [ElementNode, ...ElementNode[]];
  const ops = attrOps(line, main);
  for (const side of ['start', 'end'] as const) {
    const [was, next] = [sides[side], ends.find((e) => (e.attrs!.x === '100%') === (side === 'end'))];
    if (was && next && now[side] === look[side]) { ops.push(...attrOps(was.children![0] as ElementNode, next.children![0] as ElementNode)); continue; }
    if (was) ops.push({ op: 'delete', id: was.id });
    if (next) ops.push({ op: 'insert', parentId: n.id, node: next });
  }
  return ops;
}
/** What differs in the drawing itself; the colours of single pieces stay. */
const attrOps = (was: ElementNode, next: ElementNode): Operation[] => [...new Set([...Object.keys(was.attrs ?? {}), ...Object.keys(next.attrs ?? {})])]
  .filter((k) => k !== 'stroke' && k !== 'fill' && !deepEqual(was.attrs?.[k], next.attrs?.[k]))
  .map((k) => ({ op: 'set', id: was.id, path: `attrs.${k}`, value: next.attrs?.[k] }));
