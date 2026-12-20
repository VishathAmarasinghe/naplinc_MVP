import { FactsLlmSchema, type Source } from '@vb/schema';
import type { GraphState, NodeCtx } from '../graph/types.ts';
import { assertFilled, platformFor } from '../prompts/vars.ts';
import type { Runtime } from '../runtime.ts';
import { splitParagraphs } from '../sources/paragraphs.ts';
import { sourcesForPrompt } from './sourceText.ts';
import { verifyFacts } from './verifyFacts.ts';

/** The user's answer to the one question, as a source the facts can quote. */
function withAnswer(sources: Source[], answer: string | null | undefined): Source[] {
  const base = sources.filter((s) => s.label !== 'Your answer');
  if (!answer?.trim()) return base;
  return [...base, { id: `s${base.length + 1}`, kind: 'notes', role: 'original', label: 'Your answer', paragraphs: splitParagraphs(answer) }];
}

/** Claims with exact quotes, verified by code; conflicts flagged. Writes source/facts.json and updates source.json roles. */
export async function factsNode(rt: Runtime, s: GraphState, ctx: NodeCtx = {}): Promise<Partial<GraphState>> {
  const prompt = rt.prompts.load('facts');
  const system = assertFilled(rt.prompts.fill(prompt.text, { platform: platformFor(rt, s.brief?.platform ?? s.input.platform).name }), 'facts prompt');
  const sources = withAnswer(s.sources, s.answer);
  const user = [
    s.brief ? `Brief: core message "${s.brief.coreMessage}"; audience ${s.brief.audience}; angle ${s.brief.angle}.` : '',
    '',
    sourcesForPrompt(sources),
  ].join('\n');
  const { data, cost } = await rt.models.structured(
    { runId: s.runId, projectId: s.projectId, node: 'facts', promptVersion: prompt.version, budget: ctx.budget },
    { schema: FactsLlmSchema, schemaName: 'facts', system, user },
  );
  const { facts, dropped, conflicts } = verifyFacts(data, sources);
  const roles = new Map(data.sourceRoles.map((r) => [r.sourceId, r.role]));
  const updated = sources.map((src) => (roles.has(src.id) && src.label !== 'Your answer' ? { ...src, role: roles.get(src.id)! } : src));
  await rt.store.writeProjectFile(s.projectId, 'source/facts.json', JSON.stringify({ facts, dropped, conflicts }, null, 2));
  await rt.store.writeProjectFile(s.projectId, 'source/source.json', JSON.stringify(updated, null, 2));
  return { sources: updated, facts, dropped, conflicts, costs: [cost] };
}
