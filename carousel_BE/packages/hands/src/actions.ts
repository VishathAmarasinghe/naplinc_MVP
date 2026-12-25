import type { ElementNode, Operation } from '@vb/schema';
import { newGroupId } from './ids.ts';
import { chainNow, edit, nameAll, nameOf, nodeOf, stage, withGroup } from './stage.ts';

const setAll = (ids: string[], path: string, value: unknown): Operation[] => ids.map((id) => ({ op: 'set', id, path, value }));

/** Shifted by hand from the place that its row, stack or line gives it. */
export function isShifted(id: string): boolean {
  const node = nodeOf(id) as ElementNode | null;
  return !!(node?.move && (node.move.x || node.move.y)) || (node?.style?.position === 'relative' && !!(parseFloat(node.style.left ?? '') || parseFloat(node.style.top ?? '')));
}

export function backToPlace(id: string): void {
  stage().still();
  const paths = nodeOf(id)?.move ? ['move'] : ['style.position', 'style.left', 'style.top'];
  edit(paths.map((path): Operation => ({ op: 'set', id, path, value: undefined })), { label: `${nameOf(id)} back to its place` });
}

// ── Several parts as one ─────────────────────────────────────────────────────────────────────────────────────────

/** All of these, and nothing else, belong together. */
export function isGroup(ids: string[]): boolean {
  const group = ids.length > 1 ? nodeOf(ids[0]!)?.group : undefined;
  return !!group && ids.every((id) => nodeOf(id)?.group === group) && withGroup(ids[0]!).length === ids.length;
}
export function group(ids: string[]): void {
  stage().settle();
  if (ids.length > 1) edit(setAll(ids, 'group', newGroupId()), { label: `Group ${nameAll(ids)}` });
}
export function ungroup(ids: string[]): void {
  stage().settle();
  const all = [...new Set(ids.flatMap(withGroup))].filter((id) => nodeOf(id)?.group);
  if (all.length) edit(setAll(all, 'group', undefined), { label: 'Ungroup' });
}

// ── Locked, hidden, named ────────────────────────────────────────────────────────────────────────────────────────

export function setPinned(ids: string[], on: boolean): void {
  stage().settle();
  // Something inside a locked part is unlocked there, where the lock is.
  const at = on ? ids : [...new Set(ids.flatMap((id) => chainNow(id).filter((n) => n.pinned).map((n) => n.id)))];
  if (at.length) edit(setAll(at, 'pinned', on ? true : undefined), { label: `${on ? 'Lock' : 'Unlock'} ${nameAll(at)}` });
}
export function setHidden(ids: string[], on: boolean): void {
  stage().settle();
  edit(setAll(ids, 'hidden', on ? true : undefined), { label: `${on ? 'Hide' : 'Show'} ${nameAll(ids)}` });
}
export function rename(id: string, name: string): void {
  const next = name.trim().slice(0, 40);
  if (next && next !== nameOf(id)) edit([{ op: 'set', id, path: 'name', value: next }], { label: `Rename ${nameOf(id)}` });
}
