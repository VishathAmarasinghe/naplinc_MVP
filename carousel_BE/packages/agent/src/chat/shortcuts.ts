import { findNode } from '@vb/ops';
import type { Design, LookChoices } from '@vb/schema';

export type ChatInput = {
  projectId: string; message: string; selection: { nodeId: string; itemId?: string } | null;
  runId: string;
  /** Platform slug for a new design (workspace/platforms.json); default linkedin. */
  platform?: string;
  /** For a new carousel: ids of uploaded documents, how many slides, and whether the web may be searched. */
  files?: string[];
  slides?: number;
  research?: 'auto' | 'off';
  /** For a new carousel: what the user decided about its look. */
  look?: LookChoices;
  /** Check ids of the problems the user clicked "Fix in chat" on. */
  problems?: string[];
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
  // A few words are enough with a document: "Make a carousel".
  if (isEmptyDesign(design) && (input.files?.length || input.message.trim().split(/\s+/).length > 3)) return { kind: 'generate' };
  return null;
}
