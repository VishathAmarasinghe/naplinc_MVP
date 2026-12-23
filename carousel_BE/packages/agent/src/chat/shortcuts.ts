import type { Engine } from '@vb/schema';
import { findNode } from '@vb/ops';
import type { Design } from '@vb/schema';

export type ChatInput = {
  projectId: string; message: string; selection: { nodeId: string; itemId?: string } | null;
  format: 'single' | 'carousel'; runId: string;
  /** Platform slug for a new design (workspace/platforms.json); default linkedin. */
  platform?: string;
  /** Check ids of the problems the user clicked "Fix in chat" on. */
  problems?: string[];
  /** Which system makes a new design; default: the two agents for a single post, the classic steps for a carousel. */
  engine?: Engine;
};
export type Shortcut = { kind: 'undo' } | { kind: 'stale_selection' } | { kind: 'generate' } | null;

const UNDO = /^\s*(undo|undo that|undo it)\s*[.!]?\s*$/i;

const isEmptyDesign = (d: Design) => d.pages.every((p) => {
  const root = p.root as { children?: unknown[]; runs?: unknown[] };
  return !root.children?.length && !root.runs?.length;
});

/** Messages answered by code, with no model call. */
export function shortcut(input: ChatInput, design: Design): Shortcut {
  if (UNDO.test(input.message)) return { kind: 'undo' };
  if (input.selection && !findNode(design, input.selection.nodeId)) return { kind: 'stale_selection' };
  if (isEmptyDesign(design) && input.message.trim().split(/\s+/).length > 3) return { kind: 'generate' };
  return null;
}
