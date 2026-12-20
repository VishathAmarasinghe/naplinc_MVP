import { createIdGen, sanitise, toDesignPart, type IdGen } from '@vb/converter';
import { findNode } from '@vb/ops';
import { ALLOW, FOOTER_MANAGED, FOOTER_NOTE_MAX_WORDS, footerIds, type Design, type ElementNode, type LlmOp, type Operation, type Run } from '@vb/schema';

const SVG_TAGS = new Set<string>(ALLOW.svgTags);

/** Text runs (outside SVG art) or block data in the part or below it. */
function holdsCopy(node: unknown, inSvg = false): boolean {
  if (!node || typeof node !== 'object') return false;
  const n = node as { tag?: string; runs?: unknown[]; data?: unknown; children?: unknown[] };
  const svg = inSvg || n.tag === 'svg';
  if ((!svg && Array.isArray(n.runs) && n.runs.length > 0) || n.data !== undefined) return true;
  return Array.isArray(n.children) && n.children.some((c) => holdsCopy(c, svg));
}

/** What replaceHtml needs to resolve icon and image placeholders. */
export type ToOperationsEnv = { iconSearch?: (q: string) => string | null; assetIds?: Set<string> };

const parse = (json: string, field: string): { ok: true; value: unknown } | { ok: false; reason: string } => {
  try { return { ok: true, value: JSON.parse(json) }; } catch (e) { return { ok: false, reason: `${field} is not valid JSON: ${(e as Error).message}` }; }
};

type Point = { x: number; y: number };

/**
 * Model ops to design operations. JSON fields are parsed; anything unusable is reported, not thrown.
 * `move.x` / `move.y` become one `set move {x, y}`: the other coordinate comes from the part's move (or an earlier op
 * in this batch), else 0.
 */
export function toOperations(ops: LlmOp[], design: Design, env: ToOperationsEnv = {}): { ops: Operation[]; invalid: { op: LlmOp; reason: string }[] } {
  const out: Operation[] = [];
  let ids: IdGen | null = null;
  const invalid: { op: LlmOp; reason: string }[] = [];
  const moves = new Map<string, Point>();
  const footer = new Set(design.pages.flatMap((p) => [...footerIds(p)]));
  const pageIds = new Set(design.pages.map((p) => p.id));
  /** The footer is drawn by code (SYSTEM-CHANGES §5): any op on it or into it is refused. */
  const touchesFooter = (op: LlmOp) => ('id' in op && footer.has(op.id)) || (op.op === 'move' && footer.has(op.parentId));
  const moveOf = (id: string): Point => {
    if (moves.has(id)) return moves.get(id)!;
    const m = (findNode(design, id)?.node as { move?: Point } | undefined)?.move;
    return m ? { x: m.x, y: m.y } : { x: 0, y: 0 };
  };
  for (const op of ops) {
    if (touchesFooter(op)) { invalid.push({ op, reason: FOOTER_MANAGED }); continue; }
    switch (op.op) {
      case 'set': {
        const v = parse(op.valueJson, 'valueJson');
        if (!v.ok) { invalid.push({ op, reason: v.reason }); break; }
        if (pageIds.has(op.id)) {
          // A page takes one field here: the footer note (the call to action code draws in the footer).
          if (op.path !== 'footerNote') { invalid.push({ op, reason: `${op.id} is a page: the only path to set on a page is footerNote` }); break; }
          if (v.value !== null && typeof v.value !== 'string') { invalid.push({ op, reason: 'footerNote must be a string (at most 5 words) or null' }); break; }
          const note = typeof v.value === 'string' ? v.value.replace(/\s+/g, ' ').trim() : '';
          if (note.split(' ').length > FOOTER_NOTE_MAX_WORDS) { invalid.push({ op, reason: `footerNote must be at most ${FOOTER_NOTE_MAX_WORDS} words` }); break; }
          out.push({ op: 'setPage', pageId: op.id, footerNote: note || null });
          break;
        }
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
      case 'replaceHtml': {
        const hit = findNode(design, op.id);
        if (!hit) { invalid.push({ op, reason: `no part ${op.id}` }); break; }
        const target = hit.node as ElementNode;
        if (holdsCopy(target)) { invalid.push({ op, reason: 'replaceHtml redraws only SVG art or decorative groups; change text with setRuns' }); break; }
        const inSvg = typeof target.tag === 'string' && SVG_TAGS.has(target.tag) && target.tag !== 'svg';
        const clean = sanitise(op.html, { inSvg });
        ids ??= createIdGen(design.nextId);
        const { node } = toDesignPart(clean.html, { ids, inSvg, iconSearch: env.iconSearch ?? (() => null), assetIds: env.assetIds ?? new Set() });
        if (!node) { invalid.push({ op, reason: 'the HTML has no part left after sanitising' }); break; }
        out.push({ op: 'replace', id: op.id, node });
        break;
      }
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
