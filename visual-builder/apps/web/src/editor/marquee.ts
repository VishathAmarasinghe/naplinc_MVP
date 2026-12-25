import type { Box, Point } from './geometry.ts';
import { touching } from './pick.ts';
import { activeDoc } from './slides.ts';
import { choose, isPinned, nodeOf, useEditor, useLive, withGroup } from './store.ts';

/** A frame drawn over empty space, also from beside the page, selects every part it touches. */
let from: { at: Point; had: string[] } | null = null;

export function startMarquee(at: Point, add: boolean): void {
  from = { at, had: add ? useEditor.getState().chosen : [] };
}

export function stepMarquee(to: Point): void {
  const doc = activeDoc();
  if (!from || !doc) return;
  const { at, had } = from;
  const area: Box = { x: Math.min(at.x, to.x), y: Math.min(at.y, to.y), w: Math.abs(to.x - at.x), h: Math.abs(to.y - at.y) };
  const hit = touching(doc, area).filter((id) => nodeOf(id) && !isPinned(id));
  useLive.setState({ marquee: area, hover: null });
  choose([...new Set([...had, ...hit.flatMap(withGroup)])]);
}

export function endMarquee(): void {
  from = null;
  useLive.setState({ marquee: null });
}
