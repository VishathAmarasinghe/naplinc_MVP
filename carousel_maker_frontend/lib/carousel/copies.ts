'use client';

import { BESIDE, type Clip, isElementNode, nameAll, newKey, put, takeCopy } from '@vb/hands';
import type { Node } from '@vb/schema';
import { startMove } from './gestures';
import { useCarousel } from './store';

/** Copies with the pointer, and the clipboard. What a copy is, is in @vb/hands. */

/** Alt and a drag: the copy goes with the pointer, the original stays. */
export function startCopy(ids: string[]): boolean {
  const clip = takeCopy(ids);
  if (!clip) return false;
  const key = `copy:${newKey()}`;
  const made = put(clip, { x: 0, y: 0 }, `Copy ${nameAll(ids)}`, key);
  return made.length > 0 && startMove(made, key);
}

// ── The clipboard ────────────────────────────────────────────────────────────────────────────────────────────────

const TYPE = 'text/x-carousel';
/** The last copy of this tab, for "Paste" in a menu, where the browser does not hand out its clipboard. */
type Kept = Clip & { projectId: string };
let last: { clip: Kept; times: number } | null = null;
export const canPaste = (): boolean => !!last;

export function copyParts(ids: string[], data?: DataTransfer): void {
  const [taken, { loaded }] = [takeCopy(ids), useCarousel.getState()];
  if (!taken || !loaded) return;
  const clip: Kept = { projectId: loaded.projectId, ...taken };
  last = { clip, times: 0 };
  data?.setData(TYPE, JSON.stringify(clip));
  data?.setData('text/plain', clip.parts.map((c) => wordsIn(c.node)).filter(Boolean).join('\n'));
}
const wordsIn = (n: Node): string => (isElementNode(n) ? (n.runs ? n.runs.map((r) => r.text).join('') : (n.children ?? []).map(wordsIn).filter(Boolean).join('\n')) : '');

/** What was copied in this carousel, on the open slide. False when there is nothing of ours in the clipboard. */
export function pasteParts(data?: DataTransfer): boolean {
  const { loaded, pageId } = useCarousel.getState();
  const raw = data?.getData(TYPE);
  if (data && !raw) return false;
  if (raw && raw !== JSON.stringify(last?.clip)) {
    try { last = { clip: JSON.parse(raw) as Kept, times: 0 }; } catch { return false; }
  }
  if (!last || !loaded) return false;
  const { clip } = last;
  // Pictures belong to their carousel, so in another one those parts stay out.
  const parts = clip.projectId === loaded.projectId ? clip.parts : clip.parts.filter((c) => !JSON.stringify(c.node).includes('"asset"'));
  if (!parts.length) return false;
  const n = clip.pageId === pageId ? ++last.times : 0;
  put({ ...clip, parts }, { x: BESIDE * n, y: BESIDE * n }, 'Paste');
  return true;
}
