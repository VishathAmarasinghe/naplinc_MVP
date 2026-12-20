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
}, ctx: NodeCtx = {}): Promise<{ page: DesignDraft['pages'][number]; usedFactIds: string[]; cost: CostEntry }> {
  const system = designSystemPrompt(rt, 'design_page', { platform: s.brief?.platform ?? s.input.platform, concept: b.concept });
  const run = await runContext(rt, s, b);
  const examples = args.examples.map((e) => `${e.label}:\n${untrusted(e.html, e.label.toLowerCase().replace(/\s+/g, '_'))}`).join('\n\n');
  const user = [
    run.text,
    `Design page ${args.n} of ${args.total} (role ${args.plan.role}): ${args.plan.message}`,
    `Style reference: match these pages exactly.\n\n${examples}`,
  ].join('\n\n');
  const { data, cost } = await rt.models.structured(
    { runId: s.runId, projectId: s.projectId, node: 'design_page', branch: b.conceptId, promptVersion: system.version, budget: ctx.budget },
    { schema: DesignLlmSchema, schemaName: 'design_page', system: system.text, user, images: run.images, check: designProblems },
  );
  const [page] = toDraftPages(data.pages.slice(0, 1), args.n);
  return { page: page!, usedFactIds: data.usedFactIds, cost };
}
