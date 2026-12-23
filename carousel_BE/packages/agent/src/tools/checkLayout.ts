import { CheckLayoutArgsSchema, type CheckLayoutArgs } from '@vb/schema';
import { untrusted } from '../prompts/untrusted.ts';
import { measuredProblems, problemLine } from '../review/problems.ts';
import { textOutput, type AgentTool } from './types.ts';

export const checkLayoutTool: AgentTool<CheckLayoutArgs> = {
  name: 'check_layout',
  description: 'Render and measure pages of the working design and list every problem as "id · name · problem · measured" (cut-off and overflowing text, margins, small text, overlaps, contrast, empty space, gaps, line breaks, sizes that differ within a role).',
  schema: CheckLayoutArgsSchema,
  label: () => 'Checking layout',
  async run(args, s) {
    // The saved design's checks/latest.json is not written here: this measures the unsaved draft.
    // A made-up page id is reported back to the model, not thrown: a throw would end the run and drop the draft.
    const ids = s.draft.design.pages.map((p) => p.id);
    const unknown = args.pages.filter((p) => !ids.includes(p));
    const known = args.pages.filter((p) => ids.includes(p));
    const notFound = unknown.map((p) => `Page ${p} not found. Pages: ${ids.join(', ')}.`);
    if (unknown.length && !known.length) return textOutput(notFound.join('\n'));
    const items = await measuredProblems(s.rt, s.projectId, s.draft.design, known);
    const lines = items.map((i) => `${i.pageId}: ${problemLine(i)}`);
    return textOutput([...notFound, lines.length ? untrusted(lines.join('\n'), 'checks') : 'No layout problems.'].join('\n'));
  },
};
