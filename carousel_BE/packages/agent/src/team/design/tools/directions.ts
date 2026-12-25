import { CONCEPT_COUNT, HEADLINE_MAX_WORDS, PlanDirectionsArgsSchema, TEAM_LIMITS, type Concept, type CopySheet, type PlanDirectionsArgs } from '@vb/schema';
import { platformFor } from '../../../prompts/vars.ts';
import { sheetsAlike, toSheet } from '../sheet.ts';
import { clipWireframe, conceptsDiffer, nextNumber, settleConcepts, type ConceptRules } from '../directionRules.ts';
import { headlinesOf, isPartOf } from '../../copy.ts';
import type { TeamTool, ToolAnswer } from '../../loop.ts';
import { recentLooks } from '../../../look.ts';
import { picturesLeft } from '../pictures.ts';
import { loadTemplates, lookOf, mayUseTemplates, measuredTitleTop, mixProblems, notTheirs, originOf, styleWith } from '../templates.ts';
import { forSlide, lookSlides, type DesignCtx, type DesignWork } from '../state.ts';

const IDEA_MAX_CHARS = 120;
/** The three directions use at least this many post types (plan A12). */
const MIN_POST_TYPES = 2;

/**
 * The directions in today's concept shape, so the checks, the picker, the reports and the score sheet read them unchanged.
 * `first`: the number of the first id; "three more" goes on after the ones shown.
 */
async function toConcepts(ctx: DesignCtx, args: PlanDirectionsArgs, copy: CopySheet, first: number): Promise<{ concepts: Concept[]; problems: string[] }> {
  const look = lookOf(ctx);
  const allowed = mayUseTemplates(ctx);
  const loaded = await loadTemplates(ctx, args.directions.flatMap((d) => [d.origin.leader, ...d.origin.lenders.map((l) => l.from)]));
  const origins = args.directions.map((d, i) => ({ id: `c${first + i}`, ...originOf(d, `c${first + i}`, { loaded, allowed }) }));
  const mixed = mixProblems(origins, look, await recentLooks(ctx.rt));
  // What code settles these to when the tries run out: one look is always the agent's own.
  if (look.templates !== 'only' && !origins.some((x) => x.origin.way === 'own')) {
    const last = [...origins].reverse().find((x) => x.origin.leader !== look.template) ?? origins.at(-1);
    if (last) last.origin = { way: 'own', leader: null, lenders: [], why: '' };
  }
  const tops = new Map(await Promise.all([...new Set(origins.flatMap((x) => x.origin.leader ?? []))].map(async (n) => [n, await measuredTitleTop(ctx, loaded.get(n)!)] as const)));
  const heads = new Map(headlinesOf(copy).map((h) => [h.id, h.text]));
  const problems: string[] = [...origins.flatMap((x) => x.problems), ...mixed];
  const platform = platformFor(ctx.rt, ctx.s.input.platform);
  const concepts = args.directions.map((d, i): Concept => {
    const id = `c${first + i}`;
    const headline = heads.get(d.headlineId.replace(/[[\]\s]/g, '')) ?? copy.headline.text;
    const { origin } = origins[i]!;
    const leader = origin.leader ? loaded.get(origin.leader)! : null;
    const { sheet, problems: found } = toSheet(styleWith(d.style, leader, look, leader ? tops.get(leader.slug) ?? null : null), {
      id, brand: ctx.rt.brand, storyline: ctx.s.storyline!, platform, coverTitle: headline, origin, ...(look.background ? { ground: look.background } : {}), given: { body: !!leader || !!look.fonts?.body, repeats: !!leader },
    });
    problems.push(...found.filter(notTheirs(leader, look)).map((x) => `${id}: ${x}`));
    return {
      id, strategy: d.strategy, idea: d.idea.trim().slice(0, IDEA_MAX_CHARS) || d.mainVisual.trim().slice(0, IDEA_MAX_CHARS) || `Direction ${i + 1}`,
      headline,
      direction: {
        family: d.family, theme: sheet.theme, type: d.textDesign.trim() || 'headline large', wireframe: clipWireframe(d.wireframe) || '(none)', boldMove: d.mainVisual.trim() || d.idea.trim() || '(none)',
        material: d.material, imageBrief: d.material === 'image' ? d.imageBrief?.trim() || null : null, avoid: '',
      },
      approach: 'free', borrows: [], newIdea: '',
      postType: d.postType, mainVisual: d.mainVisual.trim(), whatItExplains: d.whatItExplains.trim(), backgroundKind: d.backgroundKind, markedWords: d.markedWords.trim(), style: sheet,
    };
  });
  return { concepts, problems };
}

/** What only the two-agent system asks of its directions; the rules of today's concepts come from conceptsDiffer. */
function ownProblems(args: PlanDirectionsArgs, copy: CopySheet, first: number, groundChosen: boolean): string[] {
  const out: string[] = [];
  const heads = new Set(headlinesOf(copy).map((h) => h.id));
  args.directions.forEach((d, i) => {
    const id = `c${first + i}`;
    if (!heads.has(d.headlineId.replace(/[[\]\s]/g, ''))) out.push(`${id}: "${d.headlineId}" is not an approved cover title (${[...heads].join(', ')})`);
    if (!d.mainVisual.trim() || !d.whatItExplains.trim()) out.push(`${id}: say what the main visual is and what it explains`);
    if (d.markedWords.trim() && !isPartOf(copy, d.markedWords)) out.push(`${id}: markedWords "${d.markedWords}" are not in the approved words`);
  });
  if (new Set(args.directions.map((d) => d.postType)).size < MIN_POST_TYPES) out.push(`use at least ${MIN_POST_TYPES} post types`);
  const kinds = args.directions.map((d) => d.backgroundKind);
  if (!groundChosen && new Set(kinds).size < kinds.length) out.push(`each direction needs another kind of background (now ${kinds.join(', ')}): a carousel whose three looks share one background looks like one option`);
  if (new Set(args.directions.map((d) => d.material)).size < 2) out.push('use at least 2 materials: three directions of one material are usually one idea drawn three ways');
  const typeOnly = args.directions.filter((d) => d.material === 'type').length;
  if (typeOnly > 1) out.push(`${typeOnly} directions are only type: at most one may do without a drawn or pictured main visual`);
  return out;
}

export async function directionRules(ctx: DesignCtx): Promise<ConceptRules> {
  const { rt, s } = ctx;
  return {
    images: await picturesLeft(rt, s.projectId, s.runId),
  };
}

const saveConcepts = (ctx: DesignCtx, concepts: Concept[]) =>
  Promise.all(concepts.map((c) => ctx.rt.store.writeProjectFile(ctx.s.projectId, `concepts/${c.id}/concept.json`, JSON.stringify(c, null, 2))));

/** The last refused directions, with what code can put right: too alike is better than no design. */
export async function settleDirections(ctx: DesignCtx, attempt: Concept[]): Promise<Concept[]> {
  const concepts = settleConcepts(attempt, await directionRules(ctx));
  await saveConcepts(ctx, concepts);
  return concepts;
}

const SENT_TO_SEARCH = 2;

export function planDirectionsTool(ctx: DesignCtx, promptVersion: string): TeamTool<PlanDirectionsArgs, DesignWork> {
  return {
    name: 'plan_directions',
    description: 'Plan three different looks for the approved storyline, the strongest first, each with its style sheet. Used once, before anything is drawn, and after you looked through the templates. Think of the idea that runs through all slides first, then the main visual of the cover, then the style. You get the reasons when they are too alike or cannot be made.',
    schema: PlanDirectionsArgsSchema,
    label: () => 'Planning three looks',
    run: async (args, w, { budget }) => {
      if (w.concepts.length) return { text: 'The looks are planned already. Draw the one you were given with draw_page.' };
      // The library is there for ideas in every carousel; not looking costs no try. Twice, then the run goes on without.
      if (mayUseTemplates(ctx) && !w.searched && w.sentToSearch < SENT_TO_SEARCH) return { text: 'Not planned yet: look through the templates first. Search with find_templates, for a style that suits this subject or for single slides that solve what yours have to do, then plan with what you saw.', patch: { sentToSearch: w.sentToSearch + 1 } };
      // A refused try ends the turn when it was the last: reading moodboards takes steps, never tries.
      const tries = w.planTries + 1;
      const last = tries >= TEAM_LIMITS.directionSteps;
      const refuse = (text: string, attempt?: Concept[]): ToolAnswer<DesignWork> => ({ text, patch: { planTries: tries, ...(attempt ? { attempt } : {}) }, ...(last ? { end: true } : {}) });
      if (args.directions.length !== CONCEPT_COUNT) return refuse(`Not accepted: ${args.directions.length} directions. Plan exactly ${CONCEPT_COUNT}.`);
      const { rt, s } = ctx;
      const first = nextNumber(s.concepts);
      const { copy } = forSlide(ctx, lookSlides(s)[0]).s;
      const { concepts, problems: sheetProblems } = await toConcepts(ctx, args, copy, first);
      const problems = [...ownProblems(args, copy, first, !!lookOf(ctx).background), ...sheetProblems, ...sheetsAlike(concepts.map((c) => ({ id: c.id, sheet: c.style! })), rt.brand, lookOf(ctx))];
      const call = { runId: s.runId, projectId: s.projectId, node: 'design_agent', promptVersion, budget };
      // The user approved the headline, however long it is: its length is no longer a question here.
      const judged = concepts.map((c) => ({ ...c, headline: c.headline.split(/\s+/).slice(0, HEADLINE_MAX_WORDS).join(' ') }));
      const differ = await conceptsDiffer(judged, async (t) => (await rt.models.embed(call, t)).vectors, await directionRules(ctx));
      if (differ.reason) problems.push(...differ.reason.split('; '));
      if (problems.length) return refuse(`Not accepted:\n${problems.map((p) => `- ${p}`).join('\n')}\n${last ? 'That was the last try: code settles the looks from this one.' : `Correct these and send all ${CONCEPT_COUNT} looks again, each complete.`}`, concepts);
      await saveConcepts(ctx, concepts);
      return { text: `Accepted: ${concepts.map((c) => `${c.id} "${c.idea}"`).join('; ')}.`, patch: { concepts, attempt: null }, end: true };
    },
  };
}
