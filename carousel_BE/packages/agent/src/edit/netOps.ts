import { deepEqual, findNode, getAt, subtreeIds } from '@vb/ops';
import type { Design, Operation } from '@vb/schema';

/** Ops that change pages or the format: when any is present the list is left exactly as it is. */
const PAGE_OPS = new Set<Operation['op']>(['addPage', 'duplicatePage', 'deletePage', 'movePage', 'setFormat']);

type Keyed = { key: string; value: unknown; saved: unknown | typeof NO_SAVED };
const NO_SAVED = Symbol('no saved value');

/** Parts whose set values cannot be collapsed safely: created, removed, replaced, freed, or with block items changed. */
function structuralIds(ops: Operation[]): Set<string> {
  const ids = new Set<string>();
  for (const op of ops) {
    if (op.op === 'insert') for (const id of subtreeIds(op.node)) ids.add(id);
    else if (op.op === 'delete' || op.op === 'replace' || op.op === 'blockItem' || op.op === 'free' || op.op === 'attach') ids.add(op.id);
  }
  return ids;
}

/** Paths on one part where one is inside another (style and style.color): collapsing those could reorder meaning. */
function overlapping(ops: Operation[]): Set<string> {
  const byId = new Map<string, Set<string>>();
  for (const op of ops) if (op.op === 'set') (byId.get(op.id) ?? byId.set(op.id, new Set()).get(op.id)!).add(op.path);
  const out = new Set<string>();
  for (const [id, paths] of byId) {
    for (const p of paths) for (const q of paths) if (p !== q && q.startsWith(`${p}.`)) { out.add(`${id}|${p}`); out.add(`${id}|${q}`); }
  }
  return out;
}

function keyed(op: Operation, base: Design, skipIds: Set<string>, skipKeys: Set<string>, tokensFree: boolean): Keyed | null {
  switch (op.op) {
    case 'set': {
      const key = `${op.id}|${op.path}`;
      if (skipIds.has(op.id) || skipKeys.has(key)) return null;
      const node = findNode(base, op.id)?.node;
      return { key: `set|${key}`, value: op.value, saved: node ? getAt(node, op.path.split('.')) : NO_SAVED };
    }
    case 'setRuns': {
      if (skipIds.has(op.id)) return null;
      const node = findNode(base, op.id)?.node as { runs?: unknown } | undefined;
      return { key: `runs|${op.id}`, value: op.runs, saved: node ? node.runs : NO_SAVED };
    }
    case 'setToken':
      return tokensFree ? { key: `token|${op.name}`, value: op.value, saved: base.tokens[op.name] } : null;
    default:
      return null;
  }
}

/**
 * The net effect of a message's ops, for the version and the change card: one op per part and field with its last
 * value, placed where that field was first changed; a field that ends at its saved value is dropped. `mark` is the
 * index where polish began; `markAt` is where the first op first changed at or after it sits in the result (null when
 * none is left). Lists that change pages or the format are returned unchanged.
 */
export function netOps(base: Design, ops: Operation[], mark: number | null): { ops: Operation[]; markAt: number | null } {
  if (ops.some((op) => PAGE_OPS.has(op.op))) return { ops, markAt: mark !== null && mark < ops.length ? mark : null };
  const skipIds = structuralIds(ops);
  const skipKeys = overlapping(ops);
  const tokensFree = !ops.some((op) => op.op === 'setTheme' || op.op === 'setPalette');
  const keys = ops.map((op) => keyed(op, base, skipIds, skipKeys, tokensFree));
  const last = new Map<string, number>();
  keys.forEach((k, i) => { if (k) last.set(k.key, i); });

  const out: Operation[] = [];
  let markAt: number | null = null;
  const seen = new Set<string>();
  ops.forEach((op, i) => {
    const k = keys[i];
    if (k) {
      if (seen.has(k.key)) return;
      seen.add(k.key);
      const finalIndex = last.get(k.key)!;
      const final = keys[finalIndex]!;
      if (final.saved !== NO_SAVED && deepEqual(final.value, final.saved)) return;
      op = ops[finalIndex]!;
    }
    if (markAt === null && mark !== null && i >= mark) markAt = out.length;
    out.push(op);
  });
  return { ops: out, markAt };
}
