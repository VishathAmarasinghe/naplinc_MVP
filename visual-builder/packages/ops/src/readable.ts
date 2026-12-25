import { type Color, type Design, type Operation, type Run } from '@vb/schema';
import { findNode, isElement } from './tree.ts';

/** Words in the colour that reads where they stand (`use`; null: there is none). Words among them that had a colour of their own lose it. */
/** `words`: only the words in the accent colour are the trouble, and this is the shade of it that reads. */
type Faint = { nodeId: string; use: string | null; words?: string };

export function readableOps(design: Design, texts: readonly Faint[]): Operation[] {
  return texts.flatMap((t): Operation[] => {
    const node = findNode(design, t.nodeId)?.node;
    if (!node || !isElement(node)) return [];
    if (t.words && node.runs) return [{ op: 'setRuns', id: node.id, runs: node.runs.map((r): Run => (r.color || r.mark === 'accent' ? { ...r, color: t.words as Color, mark: r.mark === 'accent' ? undefined : r.mark } : r)) }];
    if (!t.use) return [];
    const drawn = node.tag === 'text' || node.tag === 'tspan';
    const path = drawn ? (node.style?.fill !== undefined ? 'style.fill' : 'attrs.fill') : 'style.color';
    const runs = node.runs?.some((r) => r.color || r.mark === 'accent') ? node.runs.map((r): Run => ({ ...r, color: undefined, mark: r.mark === 'accent' ? undefined : r.mark })) : null;
    return [{ op: 'set', id: node.id, path, value: t.use as Color }, ...(runs ? [{ op: 'setRuns' as const, id: node.id, runs }] : [])];
  });
}
