import type { LangGraphRunnableConfig } from '@langchain/langgraph';
import { allowlistShortForPrompt, CLOSING_LAYOUT, COVER_LAYOUT, FONT_CATALOG, MAX_GENERATED_IMAGES, TEAM_LIMITS, type Concept } from '@vb/schema';
import { BudgetExceededError, type RunBudget } from '../../models/budget.ts';
import { themeForPrompt } from './draftPage.ts';
import { familiesForPrompt } from './directionRules.ts';
import { fontsForPrompt, innerSlides, OWN_THEME, palettesForPrompt, sheetText } from './sheet.ts';
import { assertFilled, platformVars } from '../../prompts/vars.ts';
import type { Runtime } from '../../runtime.ts';
import { brandVars, onDemandSkillList, skillText } from '../../skills/fill.ts';
import { agentTurn, type TeamTool } from '../loop.ts';
import type { TeamUpdate } from '../state.ts';
import { picturesLeft } from './pictures.ts';
import { footerWords } from './footer.ts';
import { goalsOf } from './progress.ts';
import { currentOf, DESIGN_AGENT, forSlide, lookSlides, newWork, sheetOf, type DesignCtx, type DesignWork, type DraftRecord } from './state.ts';
import { designVars } from './vars.ts';
import { seeCarouselTool } from './tools/carousel.ts';
import { planDirectionsTool, settleDirections } from './tools/directions.ts';
import { findIconTool, makePictureTool } from './tools/material.ts';
import { messageContentTool } from './tools/message.ts';
import { drawPageTool, editPageTool, goBackTool } from './tools/pages.ts';
import { designSkills, loadSkillTool } from './tools/skills.ts';
import { submitDesignTool } from './tools/submit.ts';
import { fillTemplateTool, findTemplatesTool, readTemplateTool } from './tools/templates.ts';
import { choicesText, mayUseTemplates, templatesForTask, templatesTask } from './templates.ts';
import { recentLooks, recentText } from '../../look.ts';

/**
 * The same for every carousel, look and step, so the cheap cached price applies to all of it: what changes (platform,
 * pictures left, the style sheet, the slide) is in the messages.
 */
export function designSystem(rt: Runtime): { text: string; version: string } {
  const prompt = rt.prompts.load('design_agent');
  const skill = skillText(rt, 'art-direction');
  const carousel = skillText(rt, 'carousel-design');
  const onDemand = designSkills({ rt }).map((k) => `${k.name}@${k.version}`);
  const text = [
    rt.prompts.fill(prompt.text.trim(), { ...brandVars(rt.brand), ...designVars(), artDirection: skill.text, carouselDesign: carousel.text, skillList: onDemandSkillList(rt, DESIGN_AGENT) }),
    allowlistShortForPrompt(),
    `## Brand\nName: ${rt.brand.name}. Handle: ${rt.brand.handle}. Its fonts: ${rt.brand.fonts.heading.family} and ${rt.brand.fonts.mono.family}; a look may use others.`,
    `## The brand's themes\n${Object.keys(rt.brand.themes).map((t) => themeForPrompt(rt.brand, t)).join('\n')}`,
  ].join('\n\n');
  return { text: assertFilled(text, 'design_agent prompt'), version: [prompt.version, carousel.tag, skill.tag, ...onDemand].join('+') };
}

/** The same tools in every turn, for the same reason; each one says when it is not its time. */
export function designTools(ctx: DesignCtx, promptVersion: string): TeamTool<never, DesignWork>[] {
  return [
    planDirectionsTool(ctx, promptVersion), ...(ctx.rt.templates ? [findTemplatesTool(ctx), readTemplateTool(ctx), fillTemplateTool(ctx)] : []), drawPageTool(ctx), editPageTool(ctx), goBackTool(ctx), seeCarouselTool(ctx), findIconTool(ctx),
    ...(ctx.rt.models.canMakeImages ? [makePictureTool(ctx)] : []), ...(designSkills(ctx).length ? [loadSkillTool(ctx)] : []), messageContentTool(ctx), submitDesignTool(ctx),
  ] as TeamTool<never, DesignWork>[];
}

const pictureLine = (n: number) => (n ? `Pictures left for this carousel: ${n} of ${MAX_GENERATED_IMAGES}.` : 'No pictures can be made for this carousel: use drawings, panels, icons and type.');

export async function directionsTask(ctx: DesignCtx): Promise<string> {
  const { rt, s } = ctx;
  const p = platformVars(rt, s.brief?.platform ?? s.input.platform);
  const left = await picturesLeft(rt, s.projectId, s.runId);
  const shown = s.excludeIdeas.filter(Boolean);
  const story = s.storyline!;
  const inner = innerSlides(story);
  const [cover, second] = lookSlides(s);
  const recent = await recentLooks(rt);
  const longest = inner.reduce((a, x) => (x.title.text.length > a.length ? x.title.text : a), '');
  return [
    shown.length
      ? `The user saw your looks and asks for three more. Plan three directions for this carousel with plan_directions, each a new idea, not one of these again or a variation of it:\n${shown.map((i) => `- ${i}`).join('\n')}`
      : 'Plan three directions for this carousel with plan_directions.',
    `Each direction is one look for all ${story.slides.length} slides: an idea that runs through them, and a style sheet they share. First only two slides of each are drawn, ${cover} (the cover) and ${second}, for the user to choose from; the others follow from the style sheet, drawn at the same time by colleagues who have nothing else to go by. So write it to be used by someone else.`,
    `Platform: ${p.platform}. ${p.platformNotes} The approved words win over these numbers.`,
    pictureLine(left),
    `The three differ in the idea, the main visual, the background, the colours and the fonts, not only in layout. Checked by code: each has its own strategy, its own cover family, its own kind of background and its own title font; together they use at least two post types, two materials and two sets of colours; at least one uses a theme of the brand; at most one is made of type only. Families: ${familiesForPrompt(left)}`,
    `Colours: a theme of the brand, or "${OWN_THEME}" with four colours of your own. Ready palettes, taken by their name in \`theme\` (background, text, accent, second accent):\n${palettesForPrompt(s.runId)}`,
    assertFilled(rt.prompts.fill(rt.prompts.load('design_backgrounds').text.trim(), designVars()), 'design_backgrounds prompt'),
    ...choicesText(ctx),
    ...(await templatesTask(ctx)),
    ...(recent.length ? [`The user's last carousels looked like this. Make the new one look different: other colours, other title fonts, another idea.\n${recentText(recent)}`] : []),
    `Fonts, a short list by mood (title font with text font). Choose the mood first, from the subject and the tone "${story.tone}", then the font:\n${fontsForPrompt(s.runId)}\nAny other of the ${FONT_CATALOG.length} hosted families may be named too; one that is not hosted is refused.`,
    `Sizes: every title between the cover and the closing has the same size, so the longest decides: "${longest}" (${longest.length} characters).${story.slides.some((x) => forSlide(ctx, x.id).slide.step) ? ' These slides are steps: start the title low enough that the small label "Step 1" fits above it with a clear gap, inside the margin.' : ''}`,
    `Plan every slide from ${inner[0]!.id} to ${inner.at(-1)!.id} in the style sheet: its layout and what is drawn on it. The layout follows what the slide has to do; neighbours look different, and together they still look like one carousel.`,
    'Name the thing itself in every `visual`: what a person could point at in a photo of this subject (a clock, a whiteboard, a signed form, a stuck valve), and what happens to it. Dots, circles, nodes and lines alone are no visual: with the words covered they could mean anything. The cover shows the most telling object of all, large.',
    'Before you call the tool, ask of each: would a person swiping see one carousel, and what does the picture on each slide explain that the words alone do not?',
  ].join('\n\n');
}

/** One look in full: the agent may have had it settled by code, and later slides start from it. */
export function directionText(c: Concept): string {
  const d = c.direction!;
  return [
    `Direction ${c.id}: ${c.idea}`, `Post type: ${c.postType}. Cover family: ${d.family}. Made of: ${d.material}. Kind of background: ${c.backgroundKind ?? 'free'}.`,
    `Cover title: "${c.headline}"`, `Main visual of the cover: ${c.mainVisual}`, `What it explains: ${c.whatItExplains}`, `Title design: ${d.type}`,
    `Marked words: ${c.markedWords ? `"${c.markedWords}"` : 'none'}`, ...(d.imageBrief ? [`Picture: ${d.imageBrief}`] : []), `Sketch of the cover:\n${d.wireframe}`,
    ...(c.style ? ['', `### Style sheet\n${sheetText(c.style)}`] : []),
  ].join('\n');
}

/** What is planned for one slide of the look. */
function slidePlan(ctx: DesignCtx, c: Concept, slideId: string): string {
  const { slide } = forSlide(ctx, slideId);
  const step = slide.step ? ` It is step ${slide.step.n} of ${slide.step.of}: show "Step ${slide.step.n}" once, as a small label of its own above the title, clear of it, in the same place, size and colour on every step slide. The first step slide sets this place; take it over exactly. When a template leads the look and shows steps in its own way, that way holds on every step slide instead.` : '';
  if (slide.role !== 'content') return `Use the layout "${slide.role === 'cover' ? COVER_LAYOUT : CLOSING_LAYOUT}". It may be bolder than the others, in the same style. Its title is the one text with data-role="headline", in the title font and never smaller than the other titles.`;
  const p = c.style!.slides.find((x) => x.slideId === slideId)!;
  return `Planned: the layout "${p.layout}" on background ${p.background}${p.visual ? `, showing ${p.visual}` : ''}. Another layout of the sheet is fine when it suits the words better.${step}`;
}

export async function draftTask(ctx: DesignCtx, c: Concept): Promise<string> {
  const [cover, second] = lookSlides(ctx.s);
  return [
    `Now make this one direction: draw its cover (${cover}) and its first content slide (${second}).\n${directionText(c)}`,
    'Keep its idea. Improve how it is done as you see it.',
    ...[await templatesForTask(ctx, c.style!)].filter(Boolean),
    `${cover}: ${slidePlan(ctx, c, cover)}`,
    `${second}: ${slidePlan(ctx, c, second)} This slide is the model for all the others: they copy its title, its footer and its way of drawing.${c.style!.footer ? ` Draw the footer here once (${c.style!.footer}), as one group named "${designVars().footerName}" directly in the root.` : ''}`,
    pictureLine(await picturesLeft(ctx.rt, ctx.s.projectId, ctx.s.runId)),
    `${cover}: ${footerWords(forSlide(ctx, cover)).task}\n${second}: ${footerWords(forSlide(ctx, second)).task}`,
    `When a slide needs something only the content agent can give (shorter words, an example, a label, which text may go), write to them with message_content. Look at the later slides in the plan too: now is the time to ask for them, because their words are fixed once they are drawn. When the best you can think of for a slide is dots and lines, ask for the concrete case: what does this look like in the reader's day, and which object or real words would show it? At most ${TEAM_LIMITS.exchanges} conversations for this look, the final review included. The other two looks are drawn at the same time by colleagues: what you and the content agent change here belongs to this look alone.`,
    `You have ${TEAM_LIMITS.draftSteps} steps, and at most ${TEAM_LIMITS.fullDraws} drawings of a whole slide for the two together. Submit once, when both are finished.`,
  ].join('\n\n');
}

/** The task of drawing one more slide of the picked look, beside colleagues who draw the others. */
export async function slideTask(ctx: DesignCtx, w: DesignWork, c: Concept, at: { slideId: string; background: string; storyline: string; model: string; again: string; /** What to do with the cover of another look; '' for every other slide. */ redraw: string; /** What the user wants of this slide of a finished carousel; '' while one is made. */ change: string }): Promise<string> {
  const { slide } = forSlide(ctx, at.slideId);
  const [cover, second] = lookSlides(ctx.s);
  return [
    `Draw ${at.slideId}, slide ${slide.index + 1} of ${slide.total}, of the look the user picked.${at.again ? ` An earlier try left no slide (${at.again}): start simple and get a complete slide first.` : ''}`,
    directionText(c),
    await templatesForTask(ctx, c.style!),
    `${at.background}\n\nWhat the user asked for about the design holds for your slide too. Where the words differ, the storyline below is the newer one.`,
    `## The storyline\n${at.storyline}`,
    at.redraw ? `## The cover to redraw\n${at.redraw}` : '',
    `## The slides to match\n${at.redraw ? `The first picture is the cover to redraw, the second shows ${second} as it is.` : `The pictures show ${cover} and ${second} as they are.`} ${second} is the model: your slide must look as if the same hand drew it right after. This is its HTML; take over how it writes its title, its texts and its shapes, not its composition:\n${at.model}`,
    at.change ? `## What the user wants\n${at.change}` : '',
    `## Your slide\n${slidePlan(ctx, c, at.slideId)}\nDraw only the words of ${at.slideId}. ${at.change ? 'The other slides are finished and stay as they are.' : 'The other slides are drawn by colleagues at the same time.'}`,
    slide.role === 'content' && at.slideId === second ? 'Write the footer exactly as in this HTML.' : slide.role === 'content' && sheetOf(w).footer ? `The footer is copied from ${second} by code, with the page number of this slide: do not draw one, and end your content above y ${designVars().footerTop}.` : '',
    slide.role === 'closing' ? 'It is the last slide: the thought the reader keeps, and the action when there is one. No swipe sign.' : '',
    footerWords(forSlide(ctx, at.slideId)).task,
    pictureLine(await picturesLeft(ctx.rt, ctx.s.projectId, ctx.s.runId)),
    `The words are fixed now. You have ${TEAM_LIMITS.slideSteps} steps, and at most ${TEAM_LIMITS.slideDraws} drawings of the whole slide.`,
  ].filter(Boolean).join('\n\n');
}

/** Why a stage of a draft ended, in words, when it was not submitted. */
export const STOPPED: Record<Exclude<DraftRecord['stopped'], 'done'>, string> = {
  steps: 'the designer ran out of steps', time: 'the time was up', cost: 'the run reached its cost cap', error: 'the draft broke off', user: 'you stopped it',
};

/** The final review: one designer sees all slides together and repairs the ones that do not fit. */
export function polishTask(ctx: DesignCtx, w: DesignWork, c: Concept, at: { templates: string; picked: boolean; plain: string[]; notes: string[]; exchangesLeft: number; unasked: string | null; news: string | null }): string {
  const blocked = w.slides.flatMap((id) => { const v = currentOf(w, id); return v?.blocked.length ? [`${id}, version ${v.n}:\n${v.blocked.map((b) => `- ${b}`).join('\n')}`] : []; });
  return [
    `Final review of direction ${c.id}. ${at.picked ? 'The user picked it.' : 'It goes on to be finished.'} All ${w.slides.length} slides are drawn now, by several colleagues at the same time; the picture shows them together, in their order. You are the one who makes them one carousel.`,
    `### Style sheet\n${sheetText(sheetOf(w))}`,
    `### What is planned for each slide\n${w.slides.map((id) => { const v = currentOf(w, id); return `- ${id}: "${forSlide(ctx, id).s.copy.headline.text}"${v ? `, version ${v.n}, ${v.layout}, background ${v.background}` : ''}${goalsOf(w, id).length ? `. Goals: ${goalsOf(w, id).join('; ')}` : ''}`; }).join('\n')}`,
    ...(at.templates ? [`### Its templates\n${at.templates}\nLook for the borrowed or filled slides: does any of them look foreign beside the others, or still show a sample drawing? Redraw it.`] : []),
    ...(at.news ? [`### New since you drew the first two slides\n${at.news}`] : []),
    ...(blocked.length ? [`### Blocked\n${blocked.join('\n')}\nSolve this first.`] : []),
    ...(at.plain.length ? [`${at.plain.join(', ')} could not be designed: code set the words plainly. Draw ${at.plain.length === 1 ? 'it' : 'them'} anew first.`] : []),
    ...(at.notes.length ? [`### What the designers of the single slides left for you\n${at.notes.join('\n')}\nThey could not change the words or see each other's slides. Settle what they left open; when it needs other words, write to the content agent.`] : []),
    'Judge the row, not one slide after the other. Does it look like one hand drew it? Is there a rhythm, or do neighbours look the same? Does every drawing explain its slide? Which slide would make a person stop swiping? Then repair the weakest ones, one at a time: with edit_page, or with draw_page when the composition itself is wrong. Leave alone what works.',
    ...(ctx.s.storyline!.slides.some((x) => forSlide(ctx, x.id).slide.step) ? ['Compare the step numbers first: each one shown once, at the same place, size and colour as on the first step slide, above the title unless the template of the look does it in its own way. Correct every slide where it stands elsewhere, touches the title or appears twice.'] : []),
    'A change of the title design, the footer or the way of drawing must hold for every slide. The footer is changed on the first content slide; code copies it to the others.',
    ...(at.unasked ? [`The content agent wanted to ask the user "${at.unasked}", but it could not be asked: work without it, and claim nothing it would have given.`] : []),
    `You have ${TEAM_LIMITS.polishSteps} steps; ${TEAM_LIMITS.polishDraws} of them may draw a whole slide. Keep the last five for the end: submit, repair what the other designer finds, submit again. ${at.exchangesLeft > 0 ? `You can still write to the content agent ${at.exchangesLeft} time${at.exchangesLeft === 1 ? '' : 's'}.` : 'Your conversations with the content agent for this look are used up: solve it with the words you have.'}`,
    'Look at all slides again with see_carousel after your changes. Submit when nothing you can still do would make the carousel clearly better, and say what you changed.',
  ].join('\n\n');
}

const NO_TOOL = 'That reached nobody: you work through your tools. Use one now.';

/** The turn before anything is drawn: three looks, accepted by the rules or settled by code when the tries run out. */
export async function directionsTurn(ctx: DesignCtx, budget: RunBudget, config: LangGraphRunnableConfig): Promise<TeamUpdate> {
  // "Three more" plans after the directions shown: their ids go on, and the drafts of those stay.
  const { rt, s } = ctx;
  const system = designSystem(rt);
  const steps = TEAM_LIMITS.directionSteps + designSkills(ctx).length + (mayUseTemplates(ctx) ? TEAM_LIMITS.templateSteps : 0);
  const out = await agentTurn<DesignWork>({
    rt, projectId: s.projectId, runId: s.runId, budget, emit: ctx.emit,
    agent: DESIGN_AGENT, node: 'design_agent', system: system.text, promptVersion: system.version, tools: designTools(ctx, system.version),
    maxSteps: steps, lastSteps: 'Send the three looks with plan_directions.', noTool: NO_TOOL, sent: (w) => (w.concepts.length ? w.concepts : null),
  }, { talk: [...s.designTalk, { role: 'user', text: await directionsTask(ctx) }], work: newWork() }, config);
  if (!out.work.concepts.length && !out.work.attempt) {
    if (out.stopped === 'cost') throw new BudgetExceededError('The run reached its cost cap before the directions were planned');
    throw new Error(`The design agent planned no directions in ${steps} steps`);
  }
  const added = out.work.concepts.length ? out.work.concepts : await settleDirections(ctx, out.work.attempt!);
  return { concepts: [...s.concepts, ...added], designTalk: out.talk, costs: out.costs };
}
