import type { ElementNode, IconNode, ImageNode, Operation } from '@vb/schema';
import { isDrawn } from './geometry.ts';
import { fieldFor, said } from './look.ts';
import { isElementNode, kindOf, omit } from './part.ts';
import { isText } from './pick.ts';
import { elementFor } from './slides.ts';
import { edit, isPinned, nodeOf, useEditor } from './store.ts';

/** "Copy style": the look of one part, put on others of the same kind. Words, place and size of a box stay. */

type Kind = 'text' | 'shape' | 'drawn' | 'image' | 'icon';
export type StyleCopy = { kind: Kind; values: Record<string, string | undefined>; list?: ElementNode['list']; image?: Partial<ImageNode> & { shape?: ImageNode['frame']['shape']; radius?: number | undefined }; color?: string };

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
  if (kind === 'image') { const { filters, tint, fade, frame } = node as ImageNode; return { kind, values: {}, image: { filters, tint, fade, shape: frame.shape, radius: frame.radius } }; }
  if (kind === 'icon') return { kind, values: {}, color: (node as IconNode).color };
  const { style = {}, attrs = {}, list } = node as ElementNode;
  if (kind === 'shape') return { kind, values: Object.fromEntries(SURFACE.map((k) => [k, style[k]])) };
  if (kind === 'drawn') return { kind, values: Object.fromEntries(DRAWN.map((k) => [k, style[k] ?? attrs[k]])) };
  const values = Object.fromEntries(TEXT.map((k) => {
    if (k === 'opacity' || k === 'text-decoration') return [k, style[k] ?? attrs[k]];
    if (k === 'font-size') return [k, cs.fontSize];
    if (isDrawn(el)) return [k, k === 'color' ? style.fill ?? attrs.fill ?? cs.fill : attrs[k] ?? said(id, k) ?? cs.getPropertyValue(k)];
    const own = said(id, k);
    return [k, own === undefined || (k !== 'letter-spacing' && k !== 'line-height' && /[\d.](em|%)$/.test(own)) ? cs.getPropertyValue(k) : own];
  }));
  return { kind, values, ...(list ? { list } : {}) };
}

export const canPutStyle = (id: string, copy: StyleCopy | null): boolean => !!copy && !isPinned(id) && styleKind(id) === copy.kind;

export function putStyle(ids: string[], copy: StyleCopy): void {
  const ops = ids.filter((id) => canPutStyle(id, copy)).flatMap((id): Operation[] => {
    const node = nodeOf(id)!;
    const set = (path: string, value: unknown): Operation => ({ op: 'set', id, path, value });
    if (copy.kind === 'image') { const { shape, radius, ...rest } = copy.image!; return [...Object.entries(rest).map(([k, v]) => set(k, v)), ...(shape ? [set('frame.shape', shape), set('frame.radius', radius)] : [])]; }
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
    ];
  });
  if (ops.length) edit(ops, { label: 'Put style' });
}

/** Takes the look of the selected part; the next part that is clicked gets it. */
export function startPainting(id: string): void {
  const painting = takeStyle(id);
  if (painting) useEditor.setState({ painting });
}
