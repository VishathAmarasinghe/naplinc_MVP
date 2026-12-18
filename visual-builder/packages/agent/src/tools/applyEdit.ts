import { describeOp, describeSkipped, findNode } from '@vb/ops';
import { ApplyEditArgsSchema, type ApplyEditArgs, type Design, type LlmOp } from '@vb/schema';
import { touchedPages } from '../edit/draft.ts';
import { toOperations } from '../edit/toOperations.ts';
import { untrusted } from '../prompts/untrusted.ts';
import { textOutput, type AgentTool } from './types.ts';

export const POLISH_KEEPS_TEXT = 'Polish keeps the text as it is';

/** Whether a part holds copy: text runs or block data, in it or below it. */
function holdsText(node: unknown): boolean {
  if (!node || typeof node !== 'object') return false;
  const n = node as { runs?: unknown[]; data?: unknown; children?: unknown[] };
  if ((Array.isArray(n.runs) && n.runs.length > 0) || n.data !== undefined) return true;
  return Array.isArray(n.children) && n.children.some(holdsText);
}

/**
 * A change to the copy: setRuns; a set on block data that writes a string or removes or replaces data (null, a list or
 * an object); adding or removing a block item; deleting a part that holds text.
 */
function isTextEdit(op: LlmOp, design: Design): boolean {
  switch (op.op) {
    case 'setRuns': return true;
    case 'blockItem': return op.action !== 'move';
    case 'delete': return holdsText(findNode(design, op.id)?.node);
    case 'set': {
      if (op.path !== 'data' && !op.path.startsWith('data.')) return false;
      try {
        const v: unknown = JSON.parse(op.valueJson);
        return typeof v !== 'number' && typeof v !== 'boolean';
      } catch { return false; }
    }
    default: return false;
  }
}

const section = (title: string, lines: string[]) => (lines.length ? `${title}:\n${lines.map((l) => `- ${l}`).join('\n')}` : '');

export const applyEditTool: AgentTool<ApplyEditArgs> = {
  name: 'apply_edit',
  description: 'Apply edit operations to the working design. One call may hold many ops. The result lists what applied, what was skipped (locked or missing parts), invalid ops and any new layout errors.',
  schema: ApplyEditArgsSchema,
  label: (args) => (args.ops.length === 1 ? 'Applying 1 change' : `Applying ${args.ops.length} changes`),
  async run(args, s) {
    if (!args.ops.length) return textOutput('No operations given.');
    const before = s.draft.design;
    const textOps = s.polishing ? args.ops.filter((op) => isTextEdit(op, before)) : [];
    const { ops, invalid } = toOperations(args.ops.filter((op) => !textOps.includes(op)), before);
    invalid.unshift(...textOps.map((op) => ({ op, reason: POLISH_KEEPS_TEXT })));
    const out = s.draft.apply(ops);
    s.skipped.push(...out.skipped);
    const pages = [...new Set([...touchedPages(before, out.applied), ...touchedPages(s.draft.design, out.applied)])];
    const errors = out.applied.length ? await s.draft.newErrors(pages) : [];
    const text = [
      section('Applied', out.applied.map((op) => describeOp(op, before))),
      section('Skipped', out.skipped.map((k) => describeSkipped(k, before))),
      section('Invalid', invalid.map((i) => `${JSON.stringify(i.op)}: ${i.reason}`)),
      section('New layout errors', errors.map((e) => untrusted(`${e.pageId} ${e.check} ${e.nodeId ?? ''} "${e.nodeName ?? ''}": ${e.message}`, 'checks'))),
    ].filter(Boolean).join('\n\n');
    return textOutput(text || 'Nothing changed.');
  },
};
