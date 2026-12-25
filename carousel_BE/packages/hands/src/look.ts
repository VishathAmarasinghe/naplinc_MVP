import type { ElementNode } from '@vb/schema';
import { isDrawn } from './geometry.ts';
import { isElementNode } from './part.ts';
import { chainNow, elementFor, nodeOf } from './stage.ts';

/** Words in a drawing keep their look in attributes, other texts in their style. */
export function fieldFor(id: string, css: string): string {
  const [node, el] = [nodeOf(id) as ElementNode | null, elementFor(id)];
  const inDrawing = !!el && isDrawn(el);
  const name = inDrawing && css === 'color' ? 'fill' : css;
  return inDrawing && node?.style?.[css] === undefined ? `attrs.${name}` : `style.${css}`;
}

/** What the part, or the nearest box around it, says about a property, in its own words: a colour of the palette stays one. */
export function said(id: string, css: string): string | undefined {
  for (const n of chainNow(id)) if (isElementNode(n) && n.style?.[css] !== undefined) return n.style[css];
  return undefined;
}
