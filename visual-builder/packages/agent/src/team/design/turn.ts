import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { LangGraphRunnableConfig } from '@langchain/langgraph';
import { allowlistShortForPrompt, MAX_GENERATED_IMAGES, TEAM_LIMITS, type Concept } from '@vb/schema';
import { BudgetExceededError, type RunBudget } from '../../models/budget.ts';
import { brandKitForPrompt, themeForPrompt } from '../../nodes/design.ts';
import { familiesForPrompt } from '../../nodes/concepts.ts';
import { assertFilled, platformVars } from '../../prompts/vars.ts';
import type { Runtime } from '../../runtime.ts';
import { brandVars, skillText } from '../../skills/fill.ts';
import { agentTurn, type TeamTool } from '../loop.ts';
import type { TalkMessage } from '../history.ts';
import type { TeamUpdate } from '../state.ts';
import { picturesLeft } from './pictures.ts';
import { newWork, versionOf, type DesignCtx, type DesignWork, type DraftRecord, type PageVersion } from './state.ts';
import { planDirectionsTool, settleDirections } from './tools/directions.ts';
import { findIconTool, makePictureTool } from './tools/material.ts';
import { messageContentTool } from './tools/message.ts';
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
    ...(ctx.rt.models.canMakeImages ? [makePictureTool(ctx)] : []), messageContentTool(ctx), submitDesignTool(ctx),
  ] as TeamTool<never, DesignWork>[];
}

const pictureLine = (n: number) => (n ? `Pictures left for this post: ${n} of ${MAX_GENERATED_IMAGES}.` : 'No pictures can be made for this post: use drawings, panels, icons and type.');

export async function directionsTask(ctx: DesignCtx): Promise<string> {
  const { rt, s } = ctx;
  const p = platformVars(rt, s.brief?.platform ?? s.input.platform);
  const left = await picturesLeft(rt, s.projectId, s.runId);
  const shown = s.excludeIdeas.filter(Boolean);
  return [
    shown.length
      ? `The user saw your directions and asks for three more. Plan three directions for this post with plan_directions, each a new idea, not one of these again or a variation of it:\n${shown.map((i) => `- ${i}`).join('\n')}`
      : 'Plan three directions for this post with plan_directions.',
    `Platform: ${p.platform}. ${p.platformNotes} The approved words win over these numbers.`,
    pictureLine(left),
    `The three differ in post type (at least two), main visual, background and text design, not only in layout. Three different ideas, not one idea drawn three ways: each has its own main visual. Checked by code: each has its own strategy and its own family, together they use at least two themes, at least two materials and three kinds of background, and at most one is made of type only. Give each direction the theme its idea needs: the strongest is not always the brand's default, and two may share a theme when their backgrounds differ. Families: ${familiesForPrompt(left)}`,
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
    `When the page needs something only the content agent can give (shorter words, an example, a label, which text may go), write to them with message_content. At most ${TEAM_LIMITS.exchanges} conversations for this design, its polish included. The other two directions are drawn at the same time by colleagues: what you and the content agent change here is this draft's alone.`,
    `You have ${TEAM_LIMITS.draftSteps} steps, and at most ${TEAM_LIMITS.fullDraws} of them may draw the whole page.`,
  ].join('\n\n');
}

/** Why a stage of a draft ended, in words, when it was not submitted. */
export const STOPPED: Record<Exclude<DraftRecord['stopped'], 'done'>, string> = {
  steps: 'the designer ran out of steps', time: 'the time was up', cost: 'the run reached its cost cap', error: 'the draft broke off', user: 'you stopped it',
};

/** The designer's task after the pick: a craft pass first, then the biggest weakness (plan A11). */
export function polishTask(c: Concept, at: { picked: boolean; draft: DraftRecord; current: PageVersion | null; exchangesLeft: number; unasked: string | null }): string {
  const d = at.draft;
  const how = d.submitted ? `You submitted version ${d.used} of the draft.` : `The draft ended before you submitted it (${STOPPED[d.stopped as keyof typeof STOPPED] ?? d.stopped}); it stands at version ${at.current?.n ?? d.used}.`;
  return [
    `Polish direction ${c.id} into the finished post. ${at.picked ? 'The user picked it from the three drafts.' : 'It is one of the drafts that go on to be finished.'} ${how}`,
    ...(at.current?.blocked.length ? [`Still blocked:\n${at.current.blocked.map((b) => `- ${b}`).join('\n')}\nSolve this first.`] : []),
    'Start with a craft pass over the current picture: edges that should line up and nearly do, gaps that should be equal, line breaks that split a thought, tones that fight, a drawing whose details are unfinished. Then fix the biggest weakness that is left. Keep the idea; this is finishing, not a new design.',
    ...(at.unasked ? [`The content agent wanted to ask the user "${at.unasked}", but it could not be asked: work without it, and claim nothing it would have given.`] : []),
    `You have ${TEAM_LIMITS.polishSteps} steps; ${TEAM_LIMITS.polishDraws} of them may draw the whole page anew, only if the composition itself is wrong. ${at.exchangesLeft > 0 ? `You can still write to the content agent ${at.exchangesLeft} time${at.exchangesLeft === 1 ? '' : 's'}.` : 'Your conversations with the content agent for this design are used up: solve it with the words you have.'}`,
    'Submit when nothing you can still do would make the page clearly better, and say what you changed.',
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
  // "Three more" plans after the directions shown: their ids go on, and the drafts of those stay.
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
  const added = out.work.concepts.length ? out.work.concepts : await settleDirections(ctx, out.work.attempt!);
  return { concepts: [...s.concepts, ...added], designTalk: out.talk, costs: out.costs };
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
