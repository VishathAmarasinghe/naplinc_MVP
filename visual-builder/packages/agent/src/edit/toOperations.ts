import type { LlmOp, Operation, Run } from '@vb/schema';

const parse = (json: string, field: string): { ok: true; value: unknown } | { ok: false; reason: string } => {
  try { return { ok: true, value: JSON.parse(json) }; } catch (e) { return { ok: false, reason: `${field} is not valid JSON: ${(e as Error).message}` }; }
};

/** Model ops to design operations. JSON fields are parsed; anything unusable is reported, not thrown. */
export function toOperations(ops: LlmOp[]): { ops: Operation[]; invalid: { op: LlmOp; reason: string }[] } {
  const out: Operation[] = [];
  const invalid: { op: LlmOp; reason: string }[] = [];
  for (const op of ops) {
    switch (op.op) {
      case 'set': {
        const v = parse(op.valueJson, 'valueJson');
        if (!v.ok) { invalid.push({ op, reason: v.reason }); break; }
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
