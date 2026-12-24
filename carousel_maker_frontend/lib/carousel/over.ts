import { CANVAS, type Node, type Operation } from '@vb/schema';
import { boxOf, isDrawn } from './geometry';
import type { LivePart } from './part';
import { isText } from './pick';
import { design, goTo, homeOf, select, useCarousel } from './store';

/**
 * A part that was dragged over the edge goes on on the slide beside this one. It stands on one slide only: when all of it has
 * left that slide, it moves over to the other.
 */

/** Its box on the slide it stands on, also when it was dragged by the half on another slide. */
export function homeBox(el: Element): { left: number; right: number } {
  const b = boxOf(el);
  const beside = el.closest<HTMLElement>('[data-vb-over]');
  const x = b.x - (beside ? parseFloat(beside.style.left) || 0 : 0);
  return { left: x, right: x + b.w };
}

/** The operations of a gesture, with what follows from where the parts are now. */
export function goesOver(parts: LivePart[], ops: Operation[]): Operation[] {
  const d = design();
  if (!d || !ops.length) return ops;
  const more = parts.flatMap((part): Operation[] => {
    const { el, node } = part;
    const home = homeOf(node.id);
    const at = home ? d.pages.indexOf(home) : -1;
    // Words that hang over an edge are a slip, not a wish; the user can still say so.
    if (!home || !home.root.children?.some((c) => c.id === node.id) || isDrawn(el) || (node.over === undefined && isText(el) && node.role !== 'decoration')) return [];
    if (node.over === false || el.ownerDocument.defaultView!.getComputedStyle(el).position !== 'absolute') return [];
    const { left, right } = homeBox(el);
    const side = right > CANVAS.w + 1 ? 1 : left < -1 ? -1 : 0;
    const next = side ? d.pages[at + side] : undefined;
    if (!next) return [];
    const out: Operation[] = node.over ? [] : [{ op: 'set', id: node.id, path: 'over', value: true }];
    const gone = side > 0 ? left >= CANVAS.w : right <= 0;
    // A linked part has a copy there already.
    if (!gone || node.link) return out;
    // The user goes on where the part is now.
    if (useCarousel.getState().pageId === home.id) setTimeout(() => { goTo(next.id); select(node.id); });
    return [...out, ...rehome(part, node, next.root.id, side)];
  });
  return [...ops, ...more];
}

function rehome(part: LivePart, node: Node, rootId: string, side: number): Operation[] {
  const by = -side * CANVAS.w;
  const [px, x, move] = [parseFloat(String(part.get('style.left') ?? '')), part.get('position.x'), part.get('move') as { x: number; y: number } | undefined];
  const shift: Operation[] = typeof x === 'number' ? [{ op: 'set', id: node.id, path: 'position.x', value: x + by }]
    : Number.isFinite(px) ? [{ op: 'set', id: node.id, path: 'style.left', value: `${px + by}px` }]
      : [{ op: 'set', id: node.id, path: 'move', value: { x: (move?.x ?? 0) + by, y: move?.y ?? 0 } }];
  return [{ op: 'move', id: node.id, parentId: rootId, afterId: null }, ...shift];
}
