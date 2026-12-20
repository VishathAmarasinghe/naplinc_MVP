import type { CheckItem, Design, PageMeasurement } from '@vb/schema';

const px = (n: number) => Math.round(n);
const sizesText = (s: number[]) => s.map((n) => `${n}px`).join(', ');

/**
 * Across a carousel, each text role uses the same font sizes on every page that has it: the sorted set of rendered
 * sizes per role is compared with the first page that uses the role. One error per role and differing page.
 */
export function checkTypeScaleConsistency(design: Design, ms: Record<string, PageMeasurement>): CheckItem[] {
  const byRole = new Map<string, { pageId: string; sizes: number[]; nodeId: string; nodeName: string }[]>();
  for (const p of design.pages) {
    const m = ms[p.id];
    if (!m) continue;
    const perRole = new Map<string, { sizes: Set<number>; nodeId: string; nodeName: string }>();
    for (const n of m.nodes) {
      if (n.kind !== 'text' || !n.role || n.fontSizePx === undefined) continue;
      const e = perRole.get(n.role) ?? { sizes: new Set<number>(), nodeId: n.id, nodeName: n.name ?? `${n.kind} ${n.id}` };
      e.sizes.add(px(n.fontSizePx));
      perRole.set(n.role, e);
    }
    for (const [role, e] of perRole) {
      const list = byRole.get(role) ?? [];
      list.push({ pageId: p.id, sizes: [...e.sizes].sort((a, b) => a - b), nodeId: e.nodeId, nodeName: e.nodeName });
      byRole.set(role, list);
    }
  }
  const items: CheckItem[] = [];
  for (const [role, pages] of byRole) {
    const [ref, ...rest] = pages;
    for (const p of rest) {
      if (p.sizes.join() === ref!.sizes.join()) continue;
      items.push({
        check: 'consistency', severity: 'error', pageId: p.pageId, nodeId: p.nodeId, nodeName: p.nodeName,
        message: `${role} is ${sizesText(ref!.sizes)} on ${ref!.pageId} but ${sizesText(p.sizes)} on ${p.pageId}`,
        measured: { px: p.sizes[0]! },
      });
    }
  }
  return items;
}
