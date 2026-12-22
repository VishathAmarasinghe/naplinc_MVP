import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isGraphBubbleUp, type LangGraphRunnableConfig } from '@langchain/langgraph';
import { allowlistShortForPrompt, MAX_GENERATED_IMAGES, TEAM_LIMITS, type Concept } from '@vb/schema';
import { directionLine, thumbnailUrl } from '../../graph/interrupts.ts';
import type { BranchState } from '../../graph/types.ts';
import { BudgetExceededError, type RunBudget } from '../../models/budget.ts';
import { brandKitForPrompt, themeForPrompt } from '../../nodes/design.ts';
import { familiesForPrompt } from '../../nodes/concepts.ts';
import { assertFilled, platformVars } from '../../prompts/vars.ts';
import type { Runtime } from '../../runtime.ts';
import { brandVars, skillText } from '../../skills/fill.ts';
import { agentTurn, type TeamTool, type TurnStop } from '../loop.ts';
import type { TalkMessage } from '../history.ts';
import type { TeamState, TeamUpdate } from '../state.ts';
import { loadDesign, loadReport, versionDir } from './page.ts';
import { picturesLeft } from './pictures.ts';
import { newWork, versionOf, type DesignCtx, type DesignWork, type DraftRecord, type PageVersion } from './state.ts';
import { planDirectionsTool, settleDirections } from './tools/directions.ts';
import { findIconTool, makePictureTool } from './tools/material.ts';
import { drawPageTool, editPageTool, goBackTool } from './tools/pages.ts';
import { submitDesignTool } from './tools/submit.ts';

/**
 * The same for every post, theme and step, so the cheap cached price applies to all of it: what changes (platform,
 * pictures left, the direction) is in the messages.
 */
export function designSystem(rt: Runtime): { text: string; version: string } {
  const prompt = rt.prompts.load('design_agent');
  const skill = skillText(rt, 'art-direction');
  const kit = brandKitForPrompt(rt.brand).split('\n').slice(0, -1).join('\n'); // its last line points at another prompt
  const text = [
    rt.prompts.fill(prompt.text.trim(), { ...brandVars(rt.brand), artDirection: skill.text }),
    allowlistShortForPrompt(),
    `## Brand kit\n${kit}`,
    `## Themes\n${Object.keys(rt.brand.themes).map((t) => themeForPrompt(rt.brand, t)).join('\n')}`,
  ].join('\n\n');
  return { text: assertFilled(text, 'design_agent prompt'), version: `${prompt.version}+${skill.tag}` };
}

/** The same tools in every turn, for the same reason; each one says when it is not its time. */
export function designTools(ctx: DesignCtx, promptVersion: string): TeamTool<never, DesignWork>[] {
  return [
    planDirectionsTool(ctx, promptVersion), drawPageTool(ctx), editPageTool(ctx), goBackTool(ctx), findIconTool(ctx),
    ...(ctx.rt.models.canMakeImages ? [makePictureTool(ctx)] : []), submitDesignTool(ctx),
  ] as TeamTool<never, DesignWork>[];
}

const pictureLine = (n: number) => (n ? `Pictures left for this post: ${n} of ${MAX_GENERATED_IMAGES}.` : 'No pictures can be made for this post: use drawings, panels, icons and type.');

export async function directionsTask(ctx: DesignCtx): Promise<string> {
  const { rt, s } = ctx;
  const p = platformVars(rt, s.brief?.platform ?? s.input.platform);
  const left = await picturesLeft(rt, s.projectId, s.runId);
  return [
    'Plan three directions for this post with plan_directions.',
    `Platform: ${p.platform}. ${p.platformNotes} The approved words win over these numbers.`,
    pictureLine(left),
    `The three differ in post type (at least two), main visual, background and text design, not only in layout. Three different ideas, not one idea drawn three ways: each has its own main visual. Checked by code: each has its own strategy and its own family, together they use at least two themes, at least two materials and three kinds of background, and at most one is made of type only. Families: ${familiesForPrompt(left)}`,
    'Before you call the tool, ask of each: what does the picture explain that the words alone do not?',
  ].join('\n\n');
}

/** One direction in full: the agent may have had it settled by code, and later drafts start from the same conversation. */
export function directionText(c: Concept): string {
  const d = c.direction!;
  return [
    `Direction ${c.id}: ${c.idea}`, `Post type: ${c.postType}. Theme: ${d.theme}. Family: ${d.family}. Made of: ${d.material}.`, `Headline: "${c.headline}"`,
    `Main visual: ${c.mainVisual}`, `What it explains: ${c.whatItExplains}`, `Background (${c.backgroundKind ?? 'free'}): ${c.background}`, `Headline design: ${d.type}`,
    `Marked words: ${c.markedWords ? `"${c.markedWords}"` : 'none'}`, ...(d.imageBrief ? [`Picture: ${d.imageBrief}`] : []), `Sketch:\n${d.wireframe}`,
  ].join('\n');
}

export async function draftTask(ctx: DesignCtx, c: Concept): Promise<string> {
  return [
    `Now make this one direction, from the first drawing to the finished page.\n${directionText(c)}`,
    `Keep its idea. Improve how it is done as you see it. The colours are those of the theme "${c.direction!.theme}".`,
    pictureLine(await picturesLeft(ctx.rt, ctx.s.projectId, ctx.s.runId)),
    'In this run you cannot message the content agent (message_content comes later): solve the page with the approved words, leaving out optional texts where that helps.',
    `You have ${TEAM_LIMITS.draftSteps} steps, and at most ${TEAM_LIMITS.fullDraws} of them may draw the whole page.`,
  ].join('\n\n');
}

/** The owner's own posts in workspace/references (at most two PNGs, never committed), copied into the project. */
export const REFERENCE_DIR = 'references';
const REFERENCES_MAX = 2;
export async function referencePosts(ctx: DesignCtx): Promise<string[]> {
  const dir = join(ctx.rt.workspace, REFERENCE_DIR);
  const names = (await readdir(dir).catch(() => [] as string[])).filter((f) => f.toLowerCase().endsWith('.png')).sort().slice(0, REFERENCES_MAX);
  return Promise.all(names.map(async (n) => {
    const file = `source/references/${n}`;
    if (!(await ctx.rt.store.readProjectFile(ctx.s.projectId, file))) await ctx.rt.store.writeProjectFile(ctx.s.projectId, file, await readFile(join(dir, n)));
    return file;
  }));
}
const REFERENCES_TEXT = 'Attached: posts by the studio\'s owner. They show the level we aim for: depth in the background, one main visual that explains the idea, the key words marked, finished details. Learn from their craft. Do not copy their colours, layout, brand or words: this brand, its themes and this post are different.';

async function withReferences(ctx: DesignCtx, text: string): Promise<TalkMessage> {
  const files = await referencePosts(ctx);
  return files.length ? { role: 'user', text: `${text}\n\n${REFERENCES_TEXT}`, images: files.map((file, i) => ({ file, detail: 'high', caption: `reference post ${i + 1}` })) } : { role: 'user', text };
}

const NO_TOOL = 'That reached nobody: you work through your tools. Use one now.';

/** The turn before anything is drawn: three directions, accepted by the rules or settled by code when the tries run out. */
export async function directionsTurn(ctx: DesignCtx, budget: RunBudget, config: LangGraphRunnableConfig): Promise<TeamUpdate> {
  const { rt, s } = ctx;
  const system = designSystem(rt);
  const out = await agentTurn<DesignWork>({
    rt, projectId: s.projectId, runId: s.runId, budget, emit: ctx.emit,
    agent: 'design-agent', node: 'design_agent', system: system.text, promptVersion: system.version, tools: designTools(ctx, system.version),
    maxSteps: TEAM_LIMITS.directionSteps, lastSteps: 'Send the three directions with plan_directions.', noTool: NO_TOOL, sent: (w) => (w.concepts.length ? w.concepts : null),
  }, { talk: [...s.designTalk, await withReferences(ctx, await directionsTask(ctx))], work: newWork() }, config);
  if (!out.work.concepts.length && !out.work.attempt) {
    if (out.stopped === 'cost') throw new BudgetExceededError('The run reached its cost cap before the directions were planned');
    throw new Error(`The design agent planned no directions in ${TEAM_LIMITS.directionSteps} steps`);
  }
  const concepts = out.work.concepts.length ? out.work.concepts : await settleDirections(ctx, out.work.attempt!);
  return { concepts, designTalk: out.talk, costs: out.costs };
}

/**
 * The version a draft ends with: the submitted one; at a limit the one it stands at or the last one that nothing blocks;
 * else the one with the fewest problems, the later of two equals.
 */
export function bestVersion(w: Pick<DesignWork, 'versions' | 'current'>): PageVersion | null {
  const current = versionOf(w as DesignWork, w.current);
  if (current && !current.blocked.length) return current;
  const clean = w.versions.filter((v) => !v.blocked.length);
  return clean.at(-1) ?? w.versions.reduce<PageVersion | null>((a, v) => (!a || v.blocked.length <= a.blocked.length ? v : a), null);
}

const STOPPED: Record<Exclude<DraftRecord['stopped'], 'done'>, string> = {
  steps: 'the designer ran out of steps', time: 'the time for one draft was up', cost: 'the run reached its cost cap', error: 'the draft broke off',
};

/** One direction from its first drawing to a finished page, in today's branch shape. It never throws for a bad page. */
export async function draftTurn(ctx: DesignCtx, conceptId: string, budget: RunBudget, config: LangGraphRunnableConfig): Promise<TeamUpdate> {
  const { rt, s, emit } = ctx;
  const concept = s.concepts.find((c) => c.id === conceptId)!;
  const system = designSystem(rt);
  // What a broken-off turn had: its versions are saved, so the best of them is still a result.
  let work = newWork({ concepts: s.concepts, conceptId, references: await referencePosts(ctx) });
  const tools = designTools(ctx, system.version).map((t) => ({
    ...t, run: async (...at: Parameters<typeof t.run>) => { const a = await t.run(...at); work = { ...at[1], ...a.patch }; return a; },
  }));
  const spent = budget.scope();
  let costs = spent.entries;
  let stopped: TurnStop | 'error' = 'error';
  let failure = '';
  try {
    const out = await agentTurn<DesignWork>({
      rt, projectId: s.projectId, runId: s.runId, budget: spent, emit, branch: conceptId,
      agent: 'design-agent', node: 'design_agent', system: system.text, promptVersion: system.version, tools,
      maxSteps: TEAM_LIMITS.draftSteps, lastSteps: 'Solve what is blocked, then submit your best version.', noTool: NO_TOOL,
      time: { ms: TEAM_LIMITS.draftMs, steps: TEAM_LIMITS.lateSteps, text: 'Your time is up: finish now.' },
      sent: (w) => (w.versions.length ? { submitted: w.submitted, version: w.current, blocked: versionOf(w, w.current)?.blocked } : null),
    }, { talk: [...s.designTalk, { role: 'user', text: await draftTask(ctx, concept) }], work }, config);
    ({ work, stopped, costs } = out);
  } catch (err) {
    if (isGraphBubbleUp(err) || config.signal?.aborted) throw err;
    failure = err instanceof Error ? err.message : String(err);
    console.error(`[design-agent] ${conceptId}`, err);
    emit({ type: 'error', error: { node: 'design_agent', branch: conceptId, message: failure, retryable: false } });
  }

  const v = bestVersion(work);
  const reason = work.submitted ? '' : [STOPPED[stopped as keyof typeof STOPPED], failure].filter(Boolean).join(': ');
  const draft: DraftRecord = { conceptId, versions: work.versions, draws: work.draws, pictures: work.pictures, used: v?.n ?? null, submitted: work.submitted, lastReview: work.lastReview, stopped };
  const b: BranchState = { conceptId, concept, lost: v?.lost ?? [], reports: [], rounds: Math.max(0, work.versions.length - 1), status: 'failed', roundTrip: [] };
  if (!v) {
    const message = `no page was made: ${reason}`;
    return { branches: { [conceptId]: { ...b, reason: message } }, drafts: { [conceptId]: draft }, costs, errors: [{ node: 'design_agent', branch: conceptId, message, retryable: false }] };
  }
  const design = await loadDesign(ctx, conceptId, v.n);
  const files = (from: string, to: string) => rt.store.readProjectFile(s.projectId, `${versionDir(conceptId, v.n)}/${from}`).then((buf) => buf && rt.store.writeProjectFile(s.projectId, `concepts/${conceptId}/${to}`, buf));
  await Promise.all([files('design.json', 'design.json'), files('page.png', 'render.png'), files('checks.json', 'checks.json'), files('page.html', 'design.html')]);
  emit({ type: 'concept_ready', conceptId, idea: concept.idea, thumbnail: thumbnailUrl(s.projectId, conceptId, design), direction: directionLine(concept)! });
  return {
    branches: { [conceptId]: { ...b, design, reports: [await loadReport(ctx, conceptId, v.n)], status: v.blocked.length ? 'needs_fix' : 'ready', ...(reason ? { reason: `${reason}${v.blocked.length ? `; still wrong: ${v.blocked.join(' ')}` : ''}` } : {}) } },
    drafts: { [conceptId]: draft }, costs,
  };
}
