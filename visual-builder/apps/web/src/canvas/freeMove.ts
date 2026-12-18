import { findNode, walk } from '@vb/ops';
import type { Design, Operation } from '@vb/schema';
import type { CanvasBridge } from './bridge.ts';

const INHERITED = ['font-family', 'font-size', 'font-weight', 'line-height', 'color', 'text-align', 'letter-spacing'] as const;

/** `rgb()`/`rgba()`/hex as 6-digit uppercase hex (alpha dropped); null for anything else. */
export function cssColorToHex(v: string): string | null {
  const hex = /^#([0-9a-f]{6})$/i.exec(v.trim());
  if (hex) return `#${hex[1]!.toUpperCase()}`;
  const m = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(v.trim());
  if (!m) return null;
  return `#${[m[1], m[2], m[3]].map((c) => Number(c).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/** `$token` when the colour is exactly a design token (shortest name wins), so theme edits still reach it. */
function tokenFor(design: Design, hex: string): string {
  const names = Object.entries(design.tokens)
    .filter(([, v]) => v.toUpperCase() === hex)
    .map(([k]) => k)
    .sort((a, b) => a.length - b.length || a.localeCompare(b));
  return names[0] ? `$${names[0]}` : hex;
}

/** Builds `free` for a laid-out node: its current rect, a spacer of the same size, and the text styles it inherited. */
export function freeOp(bridge: CanvasBridge, design: Design, nodeId: string): Operation {
  const rect = bridge.rectOf(nodeId) ?? { x: 64, y: 64, w: 400, h: 100 };
  const page = findNode(design, nodeId)?.page;
  let zMax = 0;
  if (page) {
    walk({ ...design, pages: [page] }, (n) => {
      const p = (n as { position?: { z: number } }).position;
      if (p) zMax = Math.max(zMax, p.z);
    });
  }
  const inherited: Record<string, string> = {};
  const el = bridge.element(nodeId);
  const cs = el ? bridge.doc.defaultView?.getComputedStyle(el) : undefined;
  if (cs) {
    for (const k of INHERITED) {
      const v = cs.getPropertyValue(k).trim();
      if (!v) continue;
      if (k === 'color') {
        const hex = cssColorToHex(v);
        if (hex) inherited[k] = tokenFor(design, hex);
      } else inherited[k] = v;
    }
  }
  // The renderer adds the node's `move` nudge on top of its position: leave it out so the part stays where it is.
  const move = (findNode(design, nodeId)?.node as { move?: { x: number; y: number } } | undefined)?.move ?? { x: 0, y: 0 };
  const r = Math.round;
  return {
    op: 'free', id: nodeId,
    position: { x: r(rect.x - move.x), y: r(rect.y - move.y), w: Math.max(1, r(rect.w)), z: zMax + 1 },
    spacer: { w: r(rect.w), h: r(rect.h) },
    inherited,
  };
}
