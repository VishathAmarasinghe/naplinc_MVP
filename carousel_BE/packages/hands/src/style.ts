import { walkNodes, type ElementNode, type IconNode, type ImageNode, type Operation } from '@vb/schema';
import { isDrawn } from './geometry.ts';
import { fieldFor, said } from './look.ts';
import { isElementNode, kindOf, omit } from './part.ts';
import { isText } from './pick.ts';
import { edit, elementFor, isPinned, nodeOf } from './stage.ts';

/** "Copy style": the look of one part, put on others of the same kind. Words, place and size of a box stay. */

type Kind = 'text' | 'shape' | 'drawn' | 'image' | 'icon';
export type StyleCopy = { kind: Kind; values: Record<string, string | undefined>; list?: ElementNode['list']; effect?: ElementNode['effect']; image?: Partial<ImageNode> & { shape?: ImageNode['frame']['shape'] }; color?: string };

const TEXT = ['font-family', 'font-weight', 'font-style', 'font-size', 'color', 'letter-spacing', 'line-height', 'text-transform', 'text-decoration', 'text-align', 'opacity'];
const SURFACE = ['background', 'background-color', 'background-image', 'border', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-color', 'border-width', 'border-style', 'border-radius', 'box-shadow', 'opacity'];
const DRAWN = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'opacity'];

export function styleKind(id: string): Kind | null {
  const [node, el] = [nodeOf(id), elementFor(id)];
  if (!node || !el) return null;
  const kind = kindOf(node);
  if (kind === 'image' || kind === 'icon') return kind;
  if (!isElementNode(node)) return null;
  if (node.runs || isText(el)) return 'text';
  if (isDrawn(el)) return 'drawn';
  return node.tag === 'svg' ? null : 'shape';
}

export function takeStyle(id: string): StyleCopy | null {
  const [kind, node, el] = [styleKind(id), nodeOf(id), elementFor(id)];
  if (!kind || !node || !el) return null;
  const cs = el.ownerDocument.defaultView!.getComputedStyle(el);
  if (kind === 'image') { const { filters, tint, fade, frame } = node as ImageNode; return { kind, values: {}, image: { filters, tint, fade, shape: frame.shape } }; }
  if (kind === 'icon') return { kind, values: {}, color: (node as IconNode).color };
  const { style = {}, attrs = {}, list, effect } = node as ElementNode;
  if (kind === 'shape') return { kind, values: Object.fromEntries(SURFACE.map((k) => [k, style[k]])) };
  if (kind === 'drawn') return { kind, values: Object.fromEntries(DRAWN.map((k) => [k, style[k] ?? attrs[k]])) };
  const values = Object.fromEntries(TEXT.map((k) => {
    if (k === 'opacity' || k === 'text-decoration') return [k, style[k] ?? attrs[k]];
    if (k === 'font-size') return [k, cs.fontSize];
    if (isDrawn(el)) return [k, k === 'color' ? style.fill ?? attrs.fill ?? cs.fill : attrs[k] ?? said(id, k) ?? cs.getPropertyValue(k)];
    const own = said(id, k);
    return [k, own === undefined || (k !== 'letter-spacing' && k !== 'line-height' && /[\d.](em|%)$/.test(own)) ? cs.getPropertyValue(k) : own];
  }));
  return { kind, values, ...(list ? { list } : {}), ...(effect ? { effect } : {}) };
}

export const canPutStyle = (id: string, copy: StyleCopy | null): boolean => !!copy && !isPinned(id) && styleKind(id) === copy.kind;

export function putStyle(ids: string[], copy: StyleCopy): void {
  const ops = ids.filter((id) => canPutStyle(id, copy)).flatMap((id): Operation[] => {
    const node = nodeOf(id)!;
    const set = (path: string, value: unknown): Operation => ({ op: 'set', id, path, value });
    if (copy.kind === 'image') { const { shape, ...rest } = copy.image!; return [...Object.entries(rest).map(([k, v]) => set(k, v)), ...(shape ? [set('frame.shape', shape)] : [])]; }
    if (copy.kind === 'icon') return [set('color', copy.color)];
    const e = node as ElementNode;
    if (copy.kind === 'shape') return Object.entries(copy.values).filter(([k, v]) => v !== e.style?.[k]).map(([k, v]) => set(`style.${k}`, v));
    if (copy.kind === 'drawn') return Object.entries(copy.values).map(([k, v]) => set(e.style?.[k] !== undefined ? `style.${k}` : `attrs.${k}`, v));
    const inDrawing = isDrawn(elementFor(id)!);
    // Words in a drawing know no alignment by lines and no line height; sizes there have no unit.
    const usable = Object.entries(copy.values).filter(([k]) => !inDrawing || !['text-align', 'line-height', 'text-transform', 'text-decoration'].includes(k));
    // What single words had of their own would hide the new look.
    const own = (e.runs ?? []).some((r) => r.bold || r.italic || r.color);
    return [
      ...usable.map(([k, v]) => { const path = fieldFor(id, k); return set(path, path.startsWith('attrs') && v ? v.replace(/px$/, '') : v); }),
      ...(own ? [{ op: 'setRuns' as const, id, runs: e.runs!.map((r) => omit(r, 'bold', 'italic', 'color')) }] : []),
      ...(!inDrawing && copy.list !== e.list ? [set('list', copy.list)] : []),
      ...(!inDrawing && JSON.stringify(copy.effect) !== JSON.stringify(e.effect) ? [set('effect', copy.effect)] : []),
    ];
  });
  if (ops.length) edit(ops, { label: 'Put style' });
}

/** One colour for the whole part: a text, an icon, the ground of a box, or everything that is painted in a drawing. */
export function paint(id: string, color: string): void {
  const [kind, node] = [styleKind(id), nodeOf(id)];
  if (!node) return;
  const set = (at: string, path: string, value: unknown): Operation => ({ op: 'set', id: at, path, value });
  const ops: Operation[] = [];
  if (kind === 'icon') ops.push(set(id, 'color', color));
  else if (isElementNode(node) && (node.tag === 'svg' || kind === 'drawn')) {
    for (const n of walkNodes(node)) {
      if (!isElementNode(n)) continue;
      for (const [group, values] of [['style', n.style], ['attrs', n.attrs]] as const) {
        for (const k of ['fill', 'stroke']) if (values?.[k] && values[k] !== 'none') ops.push(set(n.id, `${group}.${k}`, color));
      }
      if (n.filling) ops.push(set(n.id, 'filling', undefined));
    }
  } else if (kind === 'text') {
    const e = node as ElementNode;
    ops.push(set(id, fieldFor(id, 'color'), color));
    if ((e.runs ?? []).some((r) => r.color)) ops.push({ op: 'setRuns', id, runs: e.runs!.map((r) => omit(r, 'color')) });
  } else if (kind === 'shape') {
    ops.push(...['style.background-image', 'style.background-color', 'filling'].map((p) => set(id, p, undefined)), set(id, 'style.background', color));
  }
  if (ops.length) edit(ops, { label: 'Change colour' });
}

/** 1 is full, 0 cannot be seen. */
export function setStrength(id: string, opacity: number): void {
  const node = nodeOf(id);
  if (node && isElementNode(node)) edit([{ op: 'set', id, path: fieldFor(id, 'opacity'), value: opacity >= 1 ? undefined : String(Math.max(0, Math.round(opacity * 100) / 100)) }], { label: 'Change transparency' });
}
