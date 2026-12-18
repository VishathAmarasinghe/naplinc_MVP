export type Rect = { x: number; y: number; w: number; h: number };
export type Hit = { nodeId: string; itemId?: string };
export type BridgeEvent = 'click' | 'dblclick' | 'pointerdown' | 'pointermove' | 'pointerup' | 'keydown';

const SAFE_ID = /^[\w-]+$/;

/** The element for an event target. Works across the iframe boundary, where `instanceof Element` does not. */
function elementOf(target: EventTarget | null): Element | null {
  const n = target as Node | null;
  if (!n || typeof n.nodeType !== 'number') return null;
  if (n.nodeType === 1) return n as Element;
  return n.parentElement ?? null;
}

/**
 * Reads the script-free canvas iframe from the parent page (same origin, no `allow-scripts`).
 * Coordinates are unscaled page pixels; the scale transform sits outside the iframe.
 */
export class CanvasBridge {
  constructor(readonly doc: Document, readonly scale: number) {}

  nodeIdAt(target: EventTarget | null): Hit | null {
    const el = elementOf(target);
    const node = el?.closest('[data-vb-id]');
    if (!el || !node) return null;
    const nodeId = node.getAttribute('data-vb-id')!;
    const item = el.closest('[data-vb-item]');
    return item && node.contains(item) ? { nodeId, itemId: item.getAttribute('data-vb-item')! } : { nodeId };
  }

  /** The part under a page point (the iframe is unscaled and does not scroll, so page and viewport coordinates match). */
  hitAt(x: number, y: number): Hit | null {
    return this.nodeIdAt(this.doc.elementFromPoint(x, y));
  }

  element(nodeId: string): HTMLElement | null {
    if (!SAFE_ID.test(nodeId)) return null;
    return this.doc.querySelector<HTMLElement>(`[data-vb-id="${nodeId}"]`);
  }

  itemElement(nodeId: string, itemId: string): HTMLElement | null {
    if (!SAFE_ID.test(itemId)) return null;
    return this.element(nodeId)?.querySelector<HTMLElement>(`[data-vb-item="${itemId}"]`) ?? null;
  }

  /** Page element the node sits in (its rect is the origin for page coordinates). */
  private pageOf(el: Element): Element | null {
    return el.closest('[data-vb-page]');
  }

  rectOf(nodeId: string, itemId?: string): Rect | null {
    const el = itemId ? this.itemElement(nodeId, itemId) : this.element(nodeId);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const p = this.pageOf(el)?.getBoundingClientRect() ?? { left: 0, top: 0 };
    return { x: r.left - p.left, y: r.top - p.top, w: r.width, h: r.height };
  }

  /** A parent-window pointer position as page coordinates. */
  toPagePoint(clientX: number, clientY: number, iframeRect: DOMRect): { x: number; y: number } {
    return { x: (clientX - iframeRect.left) / this.scale, y: (clientY - iframeRect.top) / this.scale };
  }

  on(type: BridgeEvent, fn: (e: Event) => void): () => void {
    this.doc.addEventListener(type, fn);
    return () => this.doc.removeEventListener(type, fn);
  }
}
