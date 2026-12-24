import { MakeReviewLlmSchema, REVIEW_MIN_AVG, REVIEW_MIN_SCORE, type DesignFinding, type MakeReviewLlm } from '@vb/schema';
import { contactSheet } from '@vb/measure/node';
import type { RunBudget } from '../../models/budget.ts';
import type { ImagePart } from '../../models/messages.ts';
import { untrusted } from '../../prompts/untrusted.ts';
import { assertFilled } from '../../prompts/vars.ts';
import { skillText } from '../../skills/fill.ts';
import { loadDesign, pictureOf } from './page.ts';
import { outlineDesign } from '../../tools/outline.ts';
import { goalsOf } from './progress.ts';
import { characterOf } from './templates.ts';
import { currentOf, forSlide, lookSlides, sheetOf, type DesignCtx, type DesignWork } from './state.ts';

/**
 * The second pair of eyes: another call, with every slide at full size, that knows what each slide must achieve but not
 * what the designer wrote about it. In the paid runs of phase 2 the designer judged its own work and called weak parts
 * deliberate; somebody who did not draw them has nothing to defend.
 */
export type Critique = { findings: DesignFinding[]; summary: string; /** Nothing in it is worth another round. */ good: boolean };

const STAGE: Record<DesignWork['stage'], string> = {
  draft: 'Stage: a new look. Its cover and its first content slide, for the user to choose from three looks.',
  slide: 'Stage: one more slide of a look the user picked. The model slide comes last, only to compare the style: report nothing about it.',
  polish: 'Stage: the whole carousel, before the user gets it. Judge every slide, and how they stand beside each other.',
};

export const findingLine = (f: DesignFinding): string => `[${f.priority}] ${f.pageId}${f.partId ? ` ${f.partId}` : ''}: ${f.problem} Suggestion: ${f.fix}`;

const REFERENCE_SLIDES = 4;
/**
 * What the slides are held against: the template that leads the look, or else one of the library made for this kind of
 * content. A reviewer with nothing beside the slides called every tidy one a 4 (paid run of 2026-12-24).
 */
async function referenceFor(ctx: DesignCtx, w: DesignWork): Promise<{ name: string; image: ImagePart } | null> {
  const lib = ctx.rt.templates;
  if (!lib) return null;
  try {
    const all = (await lib.list()).sort((a, b) => a.slug.localeCompare(b.slug));
    const shape = ctx.s.storyline?.contentShape;
    const fitting = all.filter((t) => (t.filters.contentShapes as string[]).includes(shape ?? ''));
    const pool = fitting.length ? fitting : all;
    const leader = sheetOf(w).origin?.leader;
    // The same one for every stage of a look, another for the look beside it.
    const t = all.find((x) => x.slug === leader) ?? pool[(Number(/\d+/.exec(w.conceptId!)?.[0] ?? 1) - 1) % pool.length];
    if (!t) return null;
    const pictures = (await Promise.all(t.slides.slice(0, REFERENCE_SLIDES).map((x) => lib.preview(t.slug, x.id)))).flatMap((p) => p ?? []);
    if (!pictures.length) return null;
    return { name: t.slug, image: { png: await contactSheet(pictures, { columns: 2, factor: 2, gap: 24, ground: 128 }), detail: 'high', caption: 'reference: finished work of this studio about another subject' } };
  } catch (err) {
    console.warn(`[design-review] no reference: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

/**
 * What the reviewer named weighs more than its marks: a placeholder, a slide weaker than the reference or a lost character
 * is a finding, also when it listed none, and no slide with a placeholder gets a 4 for its idea or its finish.
 */
export function settle(data: MakeReviewLlm, mine: string[], keep: string | null): Critique {
  const findings = data.findings.filter((f) => mine.includes(f.pageId) && !f.needsUser);
  const judged = data.slides.filter((x) => mine.includes(x.pageId));
  const serious = (id: string) => findings.some((f) => f.pageId === id && f.priority !== 'P2');
  const add = (pageId: string, problem: string, fix: string) => findings.push({ priority: 'P1', pageId, partId: null, problem, fix, needsUser: false });
  for (const x of judged) {
    if (serious(x.pageId)) continue;
    if (x.drawing === 'placeholder') add(x.pageId, `The drawing is a placeholder. ${x.why}`, x.fix);
    else if (x.besideReference === 'weaker') add(x.pageId, `Weaker than finished work of this studio. ${x.why}`, x.fix);
  }
  if (keep && data.character === 'lost') add(mine[0]!, 'What makes the template of this look itself is gone', `Bring it back, drawn for this subject: ${keep}`);
  const capped = judged.some((x) => x.drawing === 'placeholder');
  const scores = Object.entries(data.scores).map(([area, n]) => (capped && (area === 'focus' || area === 'polish') ? Math.min(n, 2) : n));
  const enough = scores.every((x) => x >= REVIEW_MIN_SCORE) && scores.reduce((a, b) => a + b, 0) / scores.length >= REVIEW_MIN_AVG;
  return { findings, summary: data.summary, good: enough ? !findings.some((f) => f.priority !== 'P2') : !findings.length };
}

export async function critique(ctx: DesignCtx, w: DesignWork, at: { earlier: DesignFinding[]; budget: RunBudget }): Promise<Critique> {
  const { rt, s } = ctx;
  const conceptId = w.conceptId!;
  const model = lookSlides(s)[1];
  const shown = [...w.slides, ...(w.stage === 'slide' && !w.slides.includes(model) && currentOf(w, model) ? [model] : [])];
  const slides = await Promise.all(shown.map(async (id) => {
    const slide = forSlide(ctx, id);
    const v = currentOf(w, id)!;
    const png = await rt.store.readProjectFile(s.projectId, pictureOf(slide, conceptId, v.n).file);
    if (!png) throw new Error(`the picture of ${id} is missing`);
    const image: ImagePart = { png, detail: 'high', caption: id };
    const goals = goalsOf(w, id);
    const text = [
      `${id} (${slide.slide.role}): "${slide.s.copy.headline.text}"${slide.s.copy.coreMessage ? `. What it has to say: ${slide.s.copy.coreMessage}` : ''}`,
      ...(goals.length ? [`What it should achieve:\n${goals.map((g) => `- ${g}`).join('\n')}`] : []),
      `Parts:\n${outlineDesign(await loadDesign(slide, conceptId, v.n))}`,
    ].join('\n');
    return { image, text };
  }));
  const [reference, keep] = await Promise.all([referenceFor(ctx, w), characterOf(ctx, sheetOf(w))]);
  const prompt = rt.prompts.load('design_review');
  const review = skillText(rt, 'design-review');
  const design = skillText(rt, 'carousel-design');
  const context = ['Mode: make: the slides are being designed now, by somebody else.', STAGE[w.stage], 'Code has checked words, contrast, overlaps and margins already.'].join('\n');
  const user = [
    `Slides, in the order of the pictures below:\n${untrusted(slides.map((x) => x.text).join('\n\n'), 'design')}`,
    reference ? 'The last picture is the reference: finished slides of this studio, about another subject. Hold each slide against its idea, its drawing and its finish, not its subject or its colours. Report nothing about the reference itself.' : 'There is no reference picture.',
    keep ? `This look was made from a template. What makes it itself, and has to be on these slides too, drawn for their own subject: ${keep}` : 'No template leads this look: character is not_asked.',
    ...(at.earlier.length ? [`Your earlier findings, on the version before this one:\n${untrusted(at.earlier.map(findingLine).join('\n'), 'findings')}\nReport one again only when the picture still shows it. Add a new one only when it is P0.`] : []),
  ].join('\n\n');
  const { data } = await rt.models.structured({
    runId: s.runId, projectId: s.projectId, node: 'design_review', branch: conceptId, promptVersion: `${prompt.version}+${review.tag}+${design.tag}`, budget: at.budget,
  }, {
    schema: MakeReviewLlmSchema, schemaName: 'design_review', user, images: [...slides.map((x) => x.image), ...(reference ? [reference.image] : [])],
    system: assertFilled(rt.prompts.fill(prompt.text, { reviewSkill: review.text, designSkill: design.text, context }), 'design_review prompt'),
  });
  return settle(data, w.slides, keep);
}
