import { describeOp, describeSkipped } from '@vb/ops';
import { ApplyEditArgsSchema, type ApplyEditArgs } from '@vb/schema';
import { touchedPages } from '../edit/draft.ts';
import { toOperations } from '../edit/toOperations.ts';
import { untrusted } from '../prompts/untrusted.ts';
import { textOutput, type AgentTool } from './types.ts';

const section = (title: string, lines: string[]) => (lines.length ? `${title}:\n${lines.map((l) => `- ${l}`).join('\n')}` : '');

export const applyEditTool: AgentTool<ApplyEditArgs> = {
  name: 'apply_edit',
  description: 'Apply edit operations to the working design. One call may hold many ops. The result lists what applied, what was skipped (locked or missing parts), invalid ops and any new layout errors.',
  schema: ApplyEditArgsSchema,
  label: (args) => (args.ops.length === 1 ? 'Applying 1 change' : `Applying ${args.ops.length} changes`),
  async run(args, s) {
    if (!args.ops.length) return textOutput('No operations given.');
    const before = s.draft.design;
    const { ops, invalid } = toOperations(args.ops);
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
