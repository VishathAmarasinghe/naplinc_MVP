import { BriefLlmSchema, BriefSchema, MAX_PAGES, type Brief } from '@vb/schema';
import type { GraphState, NodeCtx } from '../graph/types.ts';
import type { Runtime } from '../runtime.ts';
import { sourcesForPrompt } from './sourceText.ts';

const DEFAULT_CAROUSEL_PAGES = 5;
const MIN_CAROUSEL_PAGES = 3;

function tags(raw: string[]): string[] {
  const out = [...new Set(raw.map((t) => t.toLowerCase().replace(/[^a-z0-9 -]+/g, ' ').replace(/\s+/g, ' ').trim()).filter((t) => /^[a-z0-9]/.test(t)))].slice(0, 6);
  return out.length ? out : ['general'];
}

/** Audience, core message, angle, strategy hints and the one missing piece (if any). Writes source/brief.json. */
export async function briefNode(rt: Runtime, s: GraphState, ctx: NodeCtx = {}): Promise<Partial<GraphState>> {
  const prompt = rt.prompts.load('brief');
  const pagesWanted = s.input.format === 'carousel' ? (s.input.pages ? `${s.input.pages} (the user's choice)` : 'your call, 3-8') : 'single post';
  const user = [
    `Format: ${s.input.format}. Pages: ${pagesWanted}.`,
    `Input kind: ${s.input.kind}.`,
    '',
    sourcesForPrompt(s.sources),
  ].join('\n');
  const { data, cost } = await rt.models.structured(
    { runId: s.runId, projectId: s.projectId, node: 'brief', promptVersion: prompt.version, budget: ctx.budget },
    { schema: BriefLlmSchema, schemaName: 'brief', system: prompt.text, user },
  );
  const pages = s.input.format === 'carousel'
    ? Math.min(MAX_PAGES, Math.max(MIN_CAROUSEL_PAGES, s.input.pages ?? data.pages ?? DEFAULT_CAROUSEL_PAGES))
    : undefined;
  const brief: Brief = BriefSchema.parse({
    audience: data.audience, coreMessage: data.coreMessage, angle: data.angle, tone: data.tone, format: s.input.format,
    ...(pages ? { pages } : {}), mustInclude: data.mustInclude, strategyHints: data.strategyHints,
    ...(data.missing ? { missing: data.missing } : {}), topicTags: tags(data.topicTags),
  });
  await rt.store.writeProjectFile(s.projectId, 'source/brief.json', JSON.stringify(brief, null, 2));
  return { brief, costs: [cost] };
}
