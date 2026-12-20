import { blockLimitsForPrompt } from '@vb/blocks';
import { libraryPayload } from '@vb/library';
import { ARCHETYPES, ConceptsLlmSchema, type Archetype, type Concept, type ConceptsLlm, type CostEntry, untrusted } from '@vb/schema';
import type { GraphState, NodeCtx } from '../graph/types.ts';
import { assertFilled, platformFor } from '../prompts/vars.ts';
import type { Runtime } from '../runtime.ts';
import { fileTraceSink } from '../trace/trace.ts';
import { conceptsDiffer, settleConcepts, type ConceptRules } from './conceptsDiffer.ts';

type Cliches = Record<string, string[]>;

async function cliches(rt: Runtime, topicTags: string[]): Promise<string[]> {
  const buf = await rt.store.readWorkspaceFile('cliches.json');
  let all: Cliches = {};
  try { all = buf ? (JSON.parse(buf.toString('utf8')) as Cliches) : {}; } catch { all = {}; }
  return [...new Set([...(all.general ?? []), ...topicTags.flatMap((t) => all[t] ?? [])])];
}

/** The library item files a model may see, read through the store. */
export const libraryReader = (rt: Runtime) => (itemId: string, file: string) => rt.store.readWorkspaceFile(`library/${itemId}/${file}`).catch(() => null);

/** Claims and quotes come from the sources, so they reach the model as data. */
export function factsForPrompt(s: GraphState): string {
  const facts = s.facts.filter((f) => f.approved);
  return facts.length ? untrusted(facts.map((f) => `- ${f.id}: ${f.claim} (quote: "${f.quote}")`).join('\n'), 'facts') : '(none: use no numbers or statistics)';
}

/** The brief's exact wording from the input, as data. */
export const mustIncludeForPrompt = (mustInclude: string[]): string =>
  mustInclude.length ? `Must include (exact wording from the input):\n${untrusted(mustInclude.map((m) => `- ${m}`).join('\n'), 'must_include')}` : '';

/** Library descriptions (ideas, tags, layout roles) are written from outside designs: data. */
export const libraryForPrompt = (text: string): string => untrusted(text, 'library');

const nextNumber = (concepts: Concept[]) => concepts.reduce((n, c) => Math.max(n, Number(c.id.replace(/^c/, '')) || 0), 0) + 1;

function toConcepts(data: ConceptsLlm, s: GraphState): Concept[] {
  const first = nextNumber(s.concepts);
  const known = new Set((s.library?.items ?? []).map((i) => i.item.id));
  const carousel = s.input.format === 'carousel';
  const wanted = s.brief?.pages;
  return data.concepts.map((c, i) => {
    const block = c.approach === 'block' && c.block ? c.block : undefined;
    let pages = carousel && c.pages ? c.pages : undefined;
    if (pages && wanted && pages.length > wanted) pages = [...pages.slice(0, wanted - 1), pages[pages.length - 1]!];
    return {
      id: `c${first + i}`, strategy: c.strategy, archetype: c.archetype, idea: c.idea, headline: c.headline.trim(),
      structure: c.structure.map((z) => ({ zone: z.zone, share: Math.min(1, Math.max(0, z.share)), holds: z.holds })),
      itemTreatment: c.itemTreatment?.trim() || null, visual: c.visual, approach: block ? 'block' : 'free', ...(block ? { block } : {}),
      borrows: c.borrows.filter((b) => known.has(b.itemId)), newIdea: c.newIdea, ...(pages ? { pages } : {}),
    } satisfies Concept;
  });
}

/** Archetypes this run can use: numbers need an approved fact with one, and generation has no uploaded photo. */
function usableArchetypes(s: GraphState): Archetype[] {
  const numbers = s.facts.some((f) => f.approved && f.numbers.length > 0);
  return ARCHETYPES.filter((a) => a !== 'photo-led' && (numbers || (a !== 'big-number' && a !== 'chart')));
}

function planProblem(concepts: Concept[], s: GraphState): string | null {
  if (s.input.format !== 'carousel') return null;
  const n = s.brief?.pages ?? 3;
  const bad = concepts.filter((c) => !c.pages || c.pages.length < Math.max(3, n) || c.pages.length > 8 || c.pages[0]!.role !== 'cover');
  return bad.length ? `each carousel page plan needs exactly ${n} pages starting with the cover (${bad.map((c) => c.id).join(', ')} did not)` : null;
}

/** Three different concepts (ids continue from earlier ones); checked by code, regenerated once. Writes concepts/c<n>/concept.json. */
export async function conceptsNode(rt: Runtime, s: GraphState, ctx: NodeCtx = {}): Promise<Partial<GraphState>> {
  const prompt = rt.prompts.load('concepts');
  const brief = s.brief!;
  const system = assertFilled(rt.prompts.fill(prompt.text, { platform: platformFor(rt, brief.platform).name, blockLimits: blockLimitsForPrompt() }), 'concepts prompt');
  const lib = s.library && s.references !== 'off' ? await libraryPayload(s.library, libraryReader(rt)) : { text: '', images: [] };
  const avoid = await cliches(rt, brief.topicTags);
  // "Three more": the concepts already shown, whose ideas, strategies and archetypes the new ones must leave.
  const earlier = s.concepts.filter((c) => s.excludeIdeas.includes(c.idea));
  const rules: ConceptRules = { brief, format: s.input.format, earlier, usable: usableArchetypes(s) };
  const user = [
    `Format: ${s.input.format}${s.input.format === 'carousel' ? `, ${brief.pages ?? 5} pages` : ''}.`,
    `Brief: audience ${brief.audience}. Core message: "${brief.coreMessage}". Angle: ${brief.angle}. Tone: ${brief.tone}.`,
    `Content shape: ${brief.contentShape}.`,
    brief.items?.length ? `Items (every one stays on the page):\n${untrusted(brief.items.map((x) => `- ${x}`).join('\n'), 'brief_items')}` : '',
    brief.hookOptions.length ? `Hook options: ${brief.hookOptions.map((h) => `"${h.text}" (${h.basis})`).join('; ')}.` : '',
    brief.strategyHints.length ? `Strategies that suit it: ${brief.strategyHints.join(', ')}.` : '',
    mustIncludeForPrompt(brief.mustInclude),
    `Approved facts:\n${factsForPrompt(s)}`,
    s.answer ? `The user's answer to our question: "${s.answer}"` : '',
    `Visual clichés to avoid: ${avoid.join('; ')}.`,
    lib.text ? `Library items to study:\n${libraryForPrompt(lib.text)}` : 'No library items this time (borrows stays empty).',
    earlier.length ? [
      'Already shown to the user; do not repeat or resemble these ideas:',
      ...earlier.map((c) => `- ${c.idea} (strategy ${c.strategy}, archetype ${c.archetype})`),
      'Use other archetypes and strategies: at least two of the three concepts need an archetype that is not in this list.',
    ].join('\n') : '',
  ].filter(Boolean).join('\n\n');
  const call = { runId: s.runId, projectId: s.projectId, node: 'concepts', promptVersion: prompt.version, budget: ctx.budget };
  const costs: CostEntry[] = [];
  const embed = async (texts: string[]) => {
    const r = await rt.models.embed(call, texts);
    costs.push(r.cost);
    return r.vectors;
  };
  const ask = async (u: string) => {
    const r = await rt.models.structured(call, { schema: ConceptsLlmSchema, schemaName: 'concepts', system, user: u, images: lib.images });
    costs.push(r.cost);
    return toConcepts(r.data, s);
  };
  const problemOf = async (cs: Concept[]) => planProblem(cs, s) ?? (await conceptsDiffer(cs, embed, rules)).reason;
  const logProblem = (reason: string, attempt: number) => fileTraceSink(rt.store).write(s.projectId, s.runId, {
    at: new Date().toISOString(), node: 'concepts', promptVersion: prompt.version, model: 'code', system: '', user: '', output: { differ: reason },
    inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, usd: 0, ms: 0, attempt,
  });

  let concepts = await ask(user);
  const problem = await problemOf(concepts);
  if (problem) {
    await logProblem(problem, 1);
    concepts = await ask(`${user}\n\nYour previous concepts were rejected: ${problem}. Write three new concepts that fix this.`);
    const again = await problemOf(concepts);
    if (again) {
      await logProblem(`${again} (accepted after one retry)`, 2);
      concepts = settleConcepts(concepts, rules);
    }
  }
  for (const c of concepts) await rt.store.writeProjectFile(s.projectId, `concepts/${c.id}/concept.json`, JSON.stringify(c, null, 2));
  return { concepts: [...s.concepts, ...concepts], costs };
}
