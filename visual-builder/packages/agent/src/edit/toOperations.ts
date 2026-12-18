import { findNode } from '@vb/ops';
import type { Design, LlmOp, Operation, Run } from '@vb/schema';

const parse = (json: string, field: string): { ok: true; value: unknown } | { ok: false; reason: string } => {
  try { return { ok: true, value: JSON.parse(json) }; } catch (e) { return { ok: false, reason: `${field} is not valid JSON: ${(e as Error).message}` }; }
};

type Point = { x: number; y: number };

/**
 * Model ops to design operations. JSON fields are parsed; anything unusable is reported, not thrown.
 * `move.x` / `move.y` become one `set move {x, y}`: the other coordinate comes from the part's move (or an earlier op
 * in this batch), else 0.
 */
export function toOperations(ops: LlmOp[], design: Design): { ops: Operation[]; invalid: { op: LlmOp; reason: string }[] } {
  const out: Operation[] = [];
  const invalid: { op: LlmOp; reason: string }[] = [];
  const moves = new Map<string, Point>();
  const moveOf = (id: string): Point => {
    if (moves.has(id)) return moves.get(id)!;
    const m = (findNode(design, id)?.node as { move?: Point } | undefined)?.move;
    return m ? { x: m.x, y: m.y } : { x: 0, y: 0 };
  };
  for (const op of ops) {
    switch (op.op) {
      case 'set': {
        const v = parse(op.valueJson, 'valueJson');
        if (!v.ok) { invalid.push({ op, reason: v.reason }); break; }
        if (op.path === 'move.x' || op.path === 'move.y') {
          if (typeof v.value !== 'number' || !Number.isFinite(v.value)) { invalid.push({ op, reason: `${op.path} must be a number of pixels` }); break; }
          const next = { ...moveOf(op.id), [op.path === 'move.x' ? 'x' : 'y']: v.value };
          moves.set(op.id, next);
          out.push({ op: 'set', id: op.id, path: 'move', value: next });
          break;
        }
        // JSON null removes the value.
        out.push(v.value === null ? { op: 'set', id: op.id, path: op.path } : { op: 'set', id: op.id, path: op.path, value: v.value });
        break;
      }
      case 'setRuns':
        out.push({
          op: 'setRuns', id: op.id,
          runs: op.runs.map((r): Run => ({
            text: r.text, ...(r.mark ? { mark: r.mark } : {}), ...(r.bold !== null ? { bold: r.bold } : {}), ...(r.italic !== null ? { italic: r.italic } : {}),
          })),
        });
        break;
      case 'delete': out.push({ op: 'delete', id: op.id }); break;
      case 'move': out.push({ op: 'move', id: op.id, parentId: op.parentId, afterId: op.afterId }); break;
      case 'setToken': out.push({ op: 'setToken', name: op.name, value: op.value as `#${string}` }); break;
      case 'blockItem': {
        let item: Record<string, unknown> | undefined;
        if (op.itemJson !== null) {
          const v = parse(op.itemJson, 'itemJson');
          if (!v.ok) { invalid.push({ op, reason: v.reason }); break; }
          if (!v.value || typeof v.value !== 'object' || Array.isArray(v.value)) { invalid.push({ op, reason: 'itemJson must be a JSON object' }); break; }
          item = v.value as Record<string, unknown>;
        }
        out.push({
          op: 'blockItem', id: op.id, ...(op.path ? { path: op.path } : {}), action: op.action,
          ...(op.itemId !== null ? { itemId: op.itemId } : {}), ...(item ? { item } : {}),
          ...(op.action !== 'remove' ? { afterId: op.afterId } : {}),
        });
        break;
      }
    }
  }
  return { ops: out, invalid };
}
