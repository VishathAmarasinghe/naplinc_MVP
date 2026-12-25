import { type Color, type Design, type Operation, type Run } from '@vb/schema';
import { findNode, isElement } from './tree.ts';

/** Words in the colour that reads where they stand (`use`; null: there is none). Words among them that had a colour of their own lose it. */
export function readableOps(design: Design, texts: readonly { nodeId: string; use: string | null }[]): Operation[] {
  return texts.flatMap((t): Operation[] => {
    const node = findNode(design, t.nodeId)?.node;
    if (!node || !t.use || !isElement(node)) return [];
    const drawn = node.tag === 'text' || node.tag === 'tspan';
    const path = drawn ? (node.style?.fill !== undefined ? 'style.fill' : 'attrs.fill') : 'style.color';
    const runs = node.runs?.some((r) => r.color || r.mark === 'accent') ? node.runs.map((r): Run => ({ ...r, color: undefined, mark: r.mark === 'accent' ? undefined : r.mark })) : null;
    return [{ op: 'set', id: node.id, path, value: t.use as Color }, ...(runs ? [{ op: 'setRuns' as const, id: node.id, runs }] : [])];
  });
}
