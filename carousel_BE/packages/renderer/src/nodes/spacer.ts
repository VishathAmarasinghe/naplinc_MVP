import type { SpacerNode } from '@vb/schema';
import { escapeAttr } from '../escape.ts';

/** Keeps the space a free node left behind in its old parent's flow. */
export function renderSpacer(node: SpacerNode): string {
  return `<div data-vb-id="${escapeAttr(node.id)}" data-vb-spacer style="width:${node.w}px;height:${node.h}px;flex:none"></div>`;
}
