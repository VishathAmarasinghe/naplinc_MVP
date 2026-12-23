import type { BrandKit, CheckItem, Design, MeasuredNode, PageMeasurement } from '@vb/schema';

/** Measured design checks: the exact things a vision model misses (spec 04b). */

const nameOf = (n: MeasuredNode) => n.name ?? `${n.kind} ${n.id}`;
const px = (n: number) => Math.round(n);
const isRoot = (n: MeasuredNode) => n.parentId === undefined;

function item(m: PageMeasurement, n: MeasuredNode, check: CheckItem['check'], severity: CheckItem['severity'], message: string, measured?: CheckItem['measured']): CheckItem {
  return { check, severity, pageId: m.pageId, nodeId: n.id, nodeName: nameOf(n), message, ...(measured ? { measured } : {}) };
}

/**
 * A part (not a spacer) that layout has squeezed below 1px wide or high; a deliberate 1px hairline is not squashed.
 * Parts inside an SVG are left out: a straight connector's box is 0px high, and an arrowhead or gradient has no box. A
 * squeezed diagram is reported on the svg itself.
 */
export function checkSquashed(m: PageMeasurement): CheckItem[] {
  const items: CheckItem[] = [];
  for (const n of m.nodes) {
    if (isRoot(n) || n.inSvg || n.kind === 'spacer') continue;
    const { w, h } = n.box;
    if (h < 1) items.push(item(m, n, 'squashed', 'error', `${nameOf(n)} is squashed to ${px(h)}px high`, { px: px(h) }));
    else if (w < 1) items.push(item(m, n, 'squashed', 'error', `${nameOf(n)} is squashed to ${px(w)}px wide`, { px: px(w) }));
  }
  return items;
}

/** A text part of two or more lines whose last line holds one word. */
export function checkWidows(m: PageMeasurement): CheckItem[] {
  return m.nodes
    .filter((n) => n.kind === 'text' && (n.lines ?? 0) >= 2 && n.lastLineWords === 1)
    .map((n) => item(m, n, 'widow', 'warning', `${nameOf(n)} ends with one word on its last line`));
}

const NEAR_MISS_PX = 8;
const MAX_ALIGNMENT_ITEMS = 5;
const contains = (a: MeasuredNode['box'], b: MeasuredNode['box']) => b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h;

/** Two parts whose left edges, right edges or centres are 1–8px apart: a near miss, not a choice. At most 5 per page. */
export function checkAlignment(m: PageMeasurement): CheckItem[] {
  const parts = m.nodes.filter((n) => !isRoot(n) && !n.inSvg && !n.decoration && n.kind !== 'spacer' && n.kind !== 'blockItem' && n.box.w >= 1 && n.box.h >= 1);
  const items: CheckItem[] = [];
  for (let i = 0; i < parts.length && items.length < MAX_ALIGNMENT_ITEMS; i++) {
    for (let j = i + 1; j < parts.length && items.length < MAX_ALIGNMENT_ITEMS; j++) {
      const a = parts[i]!, b = parts[j]!;
      if (contains(a.box, b.box) || contains(b.box, a.box)) continue;
      const edges: [string, number][] = [
        ['left edges', b.box.x - a.box.x],
        ['right edges', b.box.x + b.box.w - (a.box.x + a.box.w)],
        ['centres', b.box.x + b.box.w / 2 - (a.box.x + a.box.w / 2)],
      ];
      // An exact match on any edge means the pair is aligned on purpose.
      if (edges.some(([, d]) => px(Math.abs(d)) === 0)) continue;
      const miss = edges.find(([, d]) => px(Math.abs(d)) >= 1 && Math.abs(d) <= NEAR_MISS_PX);
      if (miss) items.push(item(m, b, 'alignment', 'warning', `${nameOf(a)} and ${nameOf(b)} ${miss[0]} are ${px(Math.abs(miss[1]))}px apart`, { px: px(Math.abs(miss[1])) }));
    }
  }
  return items;
}

/** A text part whose font size is not one of the brand's type scale sizes (±0.5px). */
export function checkTypeScale(m: PageMeasurement, brand: BrandKit): CheckItem[] {
  const scale = Object.values(brand.typeScale);
  return m.nodes
    .filter((n) => n.kind === 'text' && n.fontSizePx !== undefined && !scale.some((s) => Math.abs(s - n.fontSizePx!) <= 0.5))
    .map((n) => item(m, n, 'typeScale', 'warning', `${nameOf(n)} is ${px(n.fontSizePx!)}px, not on the type scale`, { px: px(n.fontSizePx!) }));
}

/** Every measured design check for one page. */
export function runDesignChecks(_design: Design, _pageId: string, m: PageMeasurement, brand: BrandKit): CheckItem[] {
  return [...checkSquashed(m), ...checkWidows(m), ...checkAlignment(m), ...checkTypeScale(m, brand)];
}
