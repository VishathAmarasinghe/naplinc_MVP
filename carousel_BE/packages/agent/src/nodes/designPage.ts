import { untrusted } from '@vb/schema';
import { DesignLlmSchema, type CostEntry, type DesignDraft } from '@vb/schema';
import type { BranchState, GraphState, NodeCtx } from '../graph/types.ts';
import type { Runtime } from '../runtime.ts';
import { designProblems, designSystemPrompt, runContext, toDraftPages } from './design.ts';

export type PagePlanEntry = NonNullable<DesignDraft['pagePlan']>[number];
export type PageExample = { label: string; html: string };

/** One carousel page (number n of total) in the style of the examples (the cover, then page 2). */
export async function designPage(rt: Runtime, s: GraphState, b: BranchState, args: {
  n: number; total: number; plan: PagePlanEntry; examples: PageExample[];
  /** What the carousel's other pages are about. */
  others: { n: number; message: string }[];
}, ctx: NodeCtx = {}): Promise<{ page: DesignDraft['pages'][number]; usedFactIds: string[]; cost: CostEntry }> {
  const system = designSystemPrompt(rt, 'design_page', { platform: s.brief?.platform ?? s.input.platform, concept: b.concept });
  const run = await runContext(rt, s, b);
  const examples = args.examples.map((e) => `${e.label}:\n${untrusted(e.html, e.label.toLowerCase().replace(/\s+/g, '_'))}`).join('\n\n');
  const user = [
    run.text,
    `Design page ${args.n} of ${args.total} (role ${args.plan.role}): ${args.plan.message}`,
    b.picture?.assetId ? `The picture is on the cover. On this page leave it out unless the page's own message needs it.` : '',
    args.others.length ? `The other pages say this, so leave it off this page:\n${args.others.map((p) => `- page ${p.n}: ${p.message}`).join('\n')}` : '',
    `Reference pages: take the style from the cover, and the layout and sizes from page 2 when it is here.\n\n${examples}`,
  ].filter(Boolean).join('\n\n');
  const { data, cost } = await rt.models.structured(
    { runId: s.runId, projectId: s.projectId, node: 'design_page', branch: b.conceptId, promptVersion: system.version, budget: ctx.budget },
    { schema: DesignLlmSchema, schemaName: 'design_page', system: system.text, user, images: run.images, check: designProblems },
  );
  const [page] = toDraftPages(data.pages.slice(0, 1), args.n);
  return { page: page!, usedFactIds: data.usedFactIds, cost };
}
