import { blockLimitsForPrompt } from '@vb/blocks';
import { libraryPayload } from '@vb/library';
import {
  COMPOSITION_FAMILIES, COMPOSITION_FAMILY_NOTES, CONCEPT_COUNT, ConceptsLlmSchema, WIREFRAME_MAX_COLS, WIREFRAME_MAX_LINES,
  type BrandKit, type CompositionFamily, type Concept, type ConceptsLlm, type CostEntry, untrusted,
} from '@vb/schema';
import type { GraphState, NodeCtx } from '../graph/types.ts';
import { assertFilled, platformFor } from '../prompts/vars.ts';
import type { Runtime } from '../runtime.ts';
import { avoidList } from '../skills/fill.ts';
import { fileTraceSink } from '../trace/trace.ts';
import { conceptsDiffer, familyOf, settleConcepts, type ConceptRules } from './conceptsDiffer.ts';
import { picturesLeft } from './makeImages.ts';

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
export const mustIncludeForPrompt = (mustInclude: string[], carousel = false): string =>
  mustInclude.length ? `Must include (exact wording from the input${carousel ? '; each term goes on the one page whose message it belongs to' : ''}):\n${untrusted(mustInclude.map((m) => `- ${m}`).join('\n'), 'must_include')}` : '';

/** Library descriptions (ideas, tags, layout roles) are written from outside designs: data. */
export const libraryForPrompt = (text: string): string => untrusted(text, 'library');

/** `{{families}}`: every composition family with its one-line description; `image-led` only when the run can make a picture. */
export const familiesForPrompt = (images = 0): string => COMPOSITION_FAMILIES.filter((f) => images > 0 || f !== 'image-led').map((f) => `${f} (${COMPOSITION_FAMILY_NOTES[f]})`).join('; ');
/** `{{themes}}`: the brand's theme names, each with its background colour. */
export const themesForPrompt = (brand: BrandKit): string => Object.entries(brand.themes).map(([name, t]) => `${name} (background ${t.bg ?? '?'})`).join(', ');
/** `{{imageAvailable}}`: how many pictures the run can still make (vb4 P3.3). */
export const imageAvailableLine = (images: number): string => (images > 0
  ? `Image generation is available in this run, for at most ${images} concept${images === 1 ? '' : 's'}; the family image-led is for those only.`
  : 'There is no image generation in this run, so `needed` is false.');

/** A wireframe within the size the prompt asks for (14 lines of 40 characters); longer lines and extra lines are clipped. */
export const clipWireframe = (w: string): string =>
  w.replace(/\r/g, '').split('\n').slice(0, WIREFRAME_MAX_LINES).map((l) => l.trimEnd().slice(0, WIREFRAME_MAX_COLS)).join('\n');

export const nextNumber = (concepts: Concept[]) => concepts.reduce((n, c) => Math.max(n, Number(c.id.replace(/^c/, '')) || 0), 0) + 1;

function toConcepts(data: ConceptsLlm, s: GraphState): Concept[] {
  const first = nextNumber(s.concepts);
  const known = new Set((s.library?.items ?? []).map((i) => i.item.id));
  const carousel = s.input.format === 'carousel';
  const wanted = s.brief?.pages;
  return data.concepts.map((c, i) => {
    // A smart block lays out several items at once, which is what a carousel's pages must not do (vb4 P7.1).
    const block = !carousel && c.approach === 'block' && c.block ? c.block : undefined;
    let pages = carousel && c.pages ? c.pages : undefined;
    if (pages && wanted && pages.length > wanted) pages = [...pages.slice(0, wanted - 1), pages[pages.length - 1]!];
    return {
      id: `c${first + i}`, strategy: c.strategy, idea: c.idea, headline: c.headline.trim(),
      direction: {
        ...c.direction, theme: c.direction.theme.trim(), wireframe: clipWireframe(c.direction.wireframe),
        imageBrief: c.direction.material === 'image' ? c.direction.imageBrief?.trim() || null : null,
      },
      approach: block ? 'block' : 'free', ...(block ? { block } : {}),
      borrows: c.borrows.filter((b) => known.has(b.itemId)), newIdea: c.newIdea, ...(pages ? { pages } : {}),
    } satisfies Concept;
  });
}

/** Families this run can use: a hero number needs an approved fact with one, and image-led needs image generation. */
function usableFamilies(s: GraphState, images: number): CompositionFamily[] {
  const numbers = s.facts.some((f) => f.approved && f.numbers.length > 0);
  return COMPOSITION_FAMILIES.filter((f) => f !== 'other' && (images > 0 || f !== 'image-led') && (numbers || f !== 'hero-number'));
}

function planProblem(concepts: Concept[], s: GraphState): string | null {
  if (s.input.format !== 'carousel') return null;
  const n = s.brief?.pages ?? 3;
  const bad = concepts.filter((c) => !c.pages || c.pages.length < Math.max(3, n) || c.pages.length > 8 || c.pages[0]!.role !== 'cover');
  return bad.length ? `each carousel page plan needs exactly ${n} pages starting with the cover (${bad.map((c) => c.id).join(', ')} did not)` : null;
}

/** CONCEPT_COUNT different concepts with art directions (ids continue from earlier ones); checked by code, regenerated once. Writes concepts/c<n>/concept.json. */
export async function conceptsNode(rt: Runtime, s: GraphState, ctx: NodeCtx = {}): Promise<Partial<GraphState>> {
  const prompt = rt.prompts.load('concepts');
  const brief = s.brief!;
  const images = picturesLeft(rt, s);
  const system = assertFilled(rt.prompts.fill(prompt.text, {
    platform: platformFor(rt, brief.platform).name, blockLimits: blockLimitsForPrompt(), conceptCount: String(CONCEPT_COUNT),
    families: familiesForPrompt(images), themes: themesForPrompt(rt.brand), imageAvailable: imageAvailableLine(images), avoidList: avoidList(rt),
  }), 'concepts prompt');
  const lib = s.library && s.references !== 'off' ? await libraryPayload(s.library, libraryReader(rt)) : { text: '', images: [] };
  const avoid = await cliches(rt, brief.topicTags);
  // "Three more": the concepts already shown, whose ideas, strategies and families the new ones must leave.
  const earlier = s.concepts.filter((c) => s.excludeIdeas.includes(c.idea));
  // The model decides first whether the post needs a picture; without that no concept may use one.
  const rulesFor = (needed: boolean): ConceptRules => ({
    brief, format: s.input.format, earlier, usable: usableFamilies(s, needed ? images : 0), themes: Object.keys(rt.brand.themes), defaultTheme: rt.brand.defaultTheme, images: needed ? images : 0,
    ...(images && !needed ? { noImage: 'you decided this post needs no picture' } : {}),
  });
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
      ...earlier.map((c) => `- ${c.idea} (strategy ${c.strategy}, family ${familyOf(c) ?? 'unknown'})`),
      'Use other families and strategies: at least two of the new concepts need a family that is not in this list.',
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
    return { concepts: toConcepts(r.data, s), rules: rulesFor(r.data.picture.needed) };
  };
  const problemOf = async (a: { concepts: Concept[]; rules: ConceptRules }) => planProblem(a.concepts, s) ?? (await conceptsDiffer(a.concepts, embed, a.rules)).reason;
  const logProblem = (reason: string, attempt: number) => fileTraceSink(rt.store).write(s.projectId, s.runId, {
    at: new Date().toISOString(), node: 'concepts', promptVersion: prompt.version, model: 'code', system: '', user: '', output: { differ: reason },
    inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, usd: 0, ms: 0, attempt,
  });

  let answer = await ask(user);
  let { concepts } = answer;
  const problem = await problemOf(answer);
  if (problem) {
    await logProblem(problem, 1);
    answer = await ask(`${user}\n\nYour previous concepts were rejected: ${problem}. Write new concepts that fix this.`);
    concepts = answer.concepts;
    const again = await problemOf(answer);
    if (again) {
      await logProblem(`${again} (accepted after one retry)`, 2);
      concepts = settleConcepts(concepts, answer.rules);
    }
  }
  for (const c of concepts) await rt.store.writeProjectFile(s.projectId, `concepts/${c.id}/concept.json`, JSON.stringify(c, null, 2));
  return { concepts: [...s.concepts, ...concepts], costs };
}
