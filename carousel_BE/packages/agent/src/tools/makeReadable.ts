import { readableOps } from '@vb/ops';
import { MakeReadableArgsSchema, type MakeReadableArgs } from '@vb/schema';
import { readingCheck } from '../review/reading.ts';
import { askedFor } from './asked.ts';
import { faintLines, pagesOf, section, slideNames, told } from './told.ts';
import { textOutput, type AgentTool } from './types.ts';

export const makeReadableTool: AgentTool<MakeReadableArgs> = {
  name: 'make_readable',
  description: 'Find every text that is hard to read on what is really behind it (patterns, pictures and gradients count as they look) and give it a colour that reads there. The accent colour stays in its family: it gets the nearest shade that reads.',
  schema: MakeReadableArgsSchema,
  label: (a) => a.summary || 'Making the words readable',
  async run(a, s) {
    const before = s.draft.design;
    const on = pagesOf(before, a.pageIds);
    if ('why' in on) return textOutput(`Nothing was changed. ${on.why}`);
    const faint = await readingCheck(s.rt, s.projectId, before, on.ids);
    if (!faint.length) return textOutput(`Every text on ${slideNames(before, on.ids)} can be read. Nothing was changed.`);
    const wish = askedFor(a.asked, s.message);
    const out = s.draft.apply(readableOps(before, faint), wish.asked ? () => true : undefined);
    const left = await readingCheck(s.rt, s.projectId, s.draft.design, [...new Set(faint.map((t) => t.pageId))]);
    const still = new Set(left.map((t) => t.nodeId));
    const text = await told(s, before, out, wish.note, [`Can be read now: ${faint.filter((t) => !still.has(t.nodeId)).map((t) => `${t.pageId} ${t.nodeId} "${t.name}"`).join(', ') || 'none'}.`], 'reading');
    // `told` names only what is new; here everything that is left counts.
    return textOutput([text, section('Still hard to read', faintLines(left))].filter(Boolean).join('\n\n'));
  },
};
