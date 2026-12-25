import { ALLOW, type ElementNode, type IconNode, type ImageNode, type Node, type SpacerNode } from '@vb/schema';
import { nodeKind } from './paths.ts';
import { isElement } from './tree.ts';

const SVG_TAGS = new Set<string>(ALLOW.svgTags);
export const isSvgTag = (tag: string): boolean => SVG_TAGS.has(tag);

const round = (v: number) => Math.round(v * 1000) / 1000 + 0;
const PX = /(-?(?:\d*\.\d+|\d+))px\b/g;
const PLAIN = /^\s*-?(?:\d*\.\d+|\d+)(?:px)?\s*$/;
const size = (v: string | undefined): number | null => (v !== undefined && PLAIN.test(v) && parseFloat(v) > 0 ? parseFloat(v) : null);
/** Every length in px of a CSS value, also inside gradients, shadows, calc() and shapes. What is relative (%, em, fr) follows by itself. */
export const scaleCss = (value: string, by: number): string => value.replace(PX, (_, n: string) => `${round(Number(n) * by)}px`);
const scaleStyle = (style: Record<string, string>, by: number) => Object.fromEntries(Object.entries(style).map(([k, v]) => [k, scaleCss(v, by)]));

/** The size a drawing has by itself, from its style or its attributes. */
function drawnSize(n: ElementNode): { w: number; h: number } | null {
  const w = size(n.style?.width) ?? size(n.attrs?.width);
  const h = size(n.style?.height) ?? size(n.attrs?.height);
  return w && h ? { w, h } : null;
}

/** Why a part cannot be scaled with everything in it, or null. */
export function scaleProblem(node: Node): string | null {
  if (nodeKind(node) === 'block') return `${node.id} is a smart block, which has a size of its own`;
  if (!isElement(node)) return null;
  if (isSvgTag(node.tag)) {
    if (node.tag !== 'svg') return `${node.id} is inside a drawing`;
    return node.attrs?.viewBox || drawnSize(node) ? null : `the drawing ${node.id} has no size of its own`;
  }
  for (const child of node.children ?? []) {
    const problem = scaleProblem(child);
    if (problem) return problem;
  }
  return null;
}

/** What is inside a drawing is measured in the units of the drawing: with a viewBox it follows the size of the drawing. */
function scaleDrawing(n: ElementNode, by: number): ElementNode {
  const own = drawnSize(n);
  const attrs = { ...(n.attrs ?? {}) };
  if (!attrs.viewBox && own) attrs.viewBox = `0 0 ${own.w} ${own.h}`;
  for (const k of ['width', 'height']) if (attrs[k] !== undefined && PLAIN.test(attrs[k]!)) attrs[k] = String(round(parseFloat(attrs[k]!) * by));
  return { ...n, attrs, ...(n.style ? { style: scaleStyle(n.style, by) } : {}) };
}

/**
 * A part and everything in it, `by` times as large. Lengths in px are multiplied; relative ones follow. What the part takes
 * over from outside (a text size) must be made its own before.
 */
export function scaleNode<T extends Node>(node: T, by: number): T {
  let n: Node = { ...node };
  if (n.move) n.move = { x: round(n.move.x * by), y: round(n.move.y * by) };
  if (n.position) {
    const p = n.position;
    n.position = { ...p, w: round(p.w * by), ...(p.h !== undefined ? { h: round(p.h * by) } : {}) };
  }
  switch (nodeKind(n)) {
    case 'image': {
      const i = n as ImageNode;
      return { ...i, frame: { ...i.frame, w: round(i.frame.w * by), h: round(i.frame.h * by), ...(i.frame.radius === undefined ? {} : { radius: round(i.frame.radius * by) }) } } as Node as T;
    }
    case 'icon': return { ...n, size: round((n as IconNode).size * by) } as Node as T;
    case 'spacer': { const s = n as SpacerNode; return { ...s, w: round(s.w * by), h: round(s.h * by) } as Node as T; }
    case 'block': return n as T;
  }
  const el = n as ElementNode;
  if (isSvgTag(el.tag)) return scaleDrawing(el, by) as Node as T;
  n = { ...el, ...(el.style ? { style: scaleStyle(el.style, by) } : {}), ...(el.children ? { children: el.children.map((c) => scaleNode(c, by)) } : {}) };
  return n as T;
}
