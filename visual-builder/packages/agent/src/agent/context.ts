import { findNode } from '@vb/ops';
import type { CheckItem, Design, Engine, Node } from '@vb/schema';
import type { RunBudget } from '../models/budget.ts';
import { untrusted } from '../prompts/untrusted.ts';
import { problemLine } from '../review/problems.ts';
import { outlineDesign } from '../tools/outline.ts';
import type { EventSink } from '../tools/types.ts';

export type AgentInput = {
  projectId: string; runId: string; message: string; format: 'single' | 'carousel'; platform?: string; engine?: Engine;
  /** Already checked to exist in the design (chat shortcuts handle a stale one). */
  selection: { nodeId: string; itemId?: string } | null;
  /** The last 6 chat messages. */
  recentChat: { role: string; text: string }[];
  lastCheckSummary: string | null;
  /** Measured problems the message names, or the one the user clicked "Fix in chat" on. */
  problems?: CheckItem[];
  design: Design; sink: EventSink; budget: RunBudget;
};

const describeNode = (n: Node) => [n.id, n.role ? `[${n.role}]` : '', n.name ? `"${n.name}"` : ''].filter(Boolean).join(' ');

/**
 * The per-request user message: tokens, the design outline, the selection (with its part JSON), last check,
 * recent chat, then the message last. The outline and the selected part are included up front so a simple edit
 * needs no read calls (each model call costs seconds).
 */
export function buildRequestMessage(input: AgentInput): string {
  const sel = input.selection ? findNode(input.design, input.selection.nodeId) : null;
  const selection = sel
    ? untrusted(describeNode(sel.node) + (input.selection?.itemId ? ` item ${input.selection.itemId}` : ''), 'selection')
      + `\nSelected part JSON: ${untrusted(JSON.stringify(sel.node).slice(0, 8192), 'part')}`
    : 'none';
  const chat = input.recentChat.length ? untrusted(input.recentChat.map((m) => `${m.role}: ${m.text}`).join('\n'), 'chat') : 'none';
  return [
    `Design tokens: ${Object.keys(input.design.tokens).join(', ')}`,
    `Design outline:\n${untrusted(outlineDesign(input.design), 'design')}`,
    `Selection: ${selection}`,
    `Last check: ${input.lastCheckSummary ? untrusted(input.lastCheckSummary, 'checks') : 'none'}`,
    ...(input.problems?.length
      ? [`Problems the request is about (id · name · problem · measured). Fix these parts first, then confirm with check_layout that each is gone:\n${untrusted(input.problems.map((c) => `${c.pageId}: ${problemLine(c)}`).join('\n'), 'problems')}`] : []),
    `Recent chat: ${chat}`,
    `Message:\n${input.message}`,
  ].join('\n\n');
}
