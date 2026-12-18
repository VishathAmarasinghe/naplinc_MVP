import { CheckLayoutArgsSchema, type CheckLayoutArgs } from '@vb/schema';
import { untrusted } from '../prompts/untrusted.ts';
import { layoutCheck } from '../renderCtx.ts';
import { textOutput, type AgentTool } from './types.ts';

export const checkLayoutTool: AgentTool<CheckLayoutArgs> = {
  name: 'check_layout',
  description: 'Render and measure pages of the working design and list layout problems (overflow, margins, small text, overlaps, contrast).',
  schema: CheckLayoutArgsSchema,
  label: () => 'Checking layout',
  async run(args, s) {
    // The saved design's checks/latest.json is not written here: this measures the unsaved draft.
    const results = await layoutCheck(s.rt, s.projectId, s.draft.design, args.pages);
    const lines = results.flatMap((r) => r.items.map((i) => `${i.pageId} ${i.severity} ${i.check} ${i.nodeId ?? '-'} "${i.nodeName ?? ''}": ${i.message}`));
    return textOutput(lines.length ? untrusted(lines.join('\n'), 'checks') : 'No layout problems.');
  },
};
