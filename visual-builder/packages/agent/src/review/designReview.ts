import { runCompositionChecks, runDesignChecks, runLayoutChecks, type CheckMode } from '@vb/checks';
import { DesignReviewLlmSchema, type CheckItem, type CostEntry, type Design, type DesignFinding, type DesignReviewScores } from '@vb/schema';
import type { RunBudget } from '../models/budget.ts';
import type { CallCtx } from '../models/client.ts';
import type { ImagePart } from '../models/messages.ts';
import { untrusted } from '../prompts/untrusted.ts';
import { assertFilled } from '../prompts/vars.ts';
import { measureDesign } from '../renderCtx.ts';
import type { Runtime } from '../runtime.ts';
import { skillText } from '../skills/fill.ts';
import { outlineDesign } from '../tools/outline.ts';

/** Pages the review looks at per round. */
export const REVIEW_MAX_PAGES = 3;

/**
 * `base` is the saved version: errors already on it are listed but do not fail the review. A generation review has no
 * saved version, so every measured error counts.
 */
export type DesignReviewArgs = {
  projectId: string; runId: string; base?: Design; design: Design; pageIds: string[]; request: string; budget: RunBudget; round: number;
  /** Generation reviews pass the concept; edits default to the user's request. */
  context?: ReviewContext;
  /** The measured check items from the check node (generation): used as the list instead of measuring again. */
  checks?: CheckItem[];
  /** The model node the call is made as: design_review (edits, default) or visual_review (generation). */
  node?: 'design_review' | 'visual_review';
  /** The concept being reviewed (generation): kept on the cost entry and in screenshot names, so parallel branches do not collide. */
  branch?: string;
};
export type DesignReviewResult = {
  passed: boolean; scores: DesignReviewScores; findings: DesignFinding[]; summary: string;
  /** Every measured problem on the reviewed pages, and the errors among them that the saved version did not have. */
  checks: CheckItem[]; newErrors: CheckItem[]; images: ImagePart[];
  /** The review call's cost (already added to the budget and the trace). */
  cost: CostEntry;
};

/**
 * Pass rule (spec 04b, same threshold as spec 06): no P0 the agent can fix, no new measured error, every score ≥ 3,
 * average ≥ 3.5. A P0 only the user can fix (a missing photo) is reported to them instead.
 */
export function reviewPasses(scores: DesignReviewScores, findings: DesignFinding[], newErrors: CheckItem[]): boolean {
  const values = Object.values(scores);
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  return !findings.some((f) => f.priority === 'P0' && !f.needsUser) && !newErrors.some((c) => c.severity === 'error')
    && values.every((v) => v >= 3) && avg >= 3.5 - 1e-9;
}

const checkKey = (c: CheckItem) => `${c.check}|${c.pageId}|${c.nodeId ?? ''}`;

/** One line per measured problem, for the reviewer and the agent; problems the saved version had are marked. */
export function measuredText(checks: CheckItem[], newErrors: CheckItem[] = checks): string {
  const fresh = new Set(newErrors.map(checkKey));
  const line = (c: CheckItem) => {
    const old = c.severity === 'error' && !fresh.has(checkKey(c)) ? ' (already there before this change)' : '';
    return `- [${c.severity}] ${c.pageId} ${c.nodeId ?? ''} ${c.message}${old}`.replace(/\s+/g, ' ').trim();
  };
  return checks.length ? checks.map(line).join('\n') : 'none';
}

/** What the review is of: generation (the concept to judge) or an edit (the user's request), for `{{context}}`. */
export type ReviewContext =
  | { mode: 'generation'; coreMessage: string; idea: string; archetype: string; headline: string }
  | { mode: 'edit'; request: string; problemIds?: string[] };

/**
 * `{{context}}` in design_review (SYSTEM-CHANGES §9). The measured problems are listed in the message with the outline;
 * text from the user and the brief is data.
 */
export function reviewContext(c: ReviewContext): string {
  if (c.mode === 'generation') {
    return [
      'Mode: generation: a first draft, before the user sees it.',
      `Core message: ${untrusted(c.coreMessage, 'core_message')}`,
      `Concept: idea ${untrusted(c.idea, 'idea')}, archetype ${c.archetype}, headline ${untrusted(c.headline, 'headline')}.`,
      'Measured problems: listed with the outline below.',
    ].join('\n');
  }
  return [
    'Mode: edit: the designer changed the design for the user.',
    `The user asked: ${untrusted(c.request, 'request')}`,
    ...(c.problemIds?.length ? [`Problems the request is about: ${c.problemIds.join(', ')}.`] : []),
    'Measured problems now: listed with the outline below.',
  ].join('\n');
}

const pageChecks = (rt: Runtime, design: Design, id: string, m: Parameters<typeof runLayoutChecks>[2], mode: CheckMode) =>
  [...runLayoutChecks(design, id, m, rt.brand), ...runDesignChecks(design, id, m, rt.brand), ...runCompositionChecks(design, id, m, { mode })];

/**
 * Screenshot and measure the pages, run the layout and design checks, and ask the vision model for a scored review.
 * Pass or fail is decided here, by code.
 */
export async function designReview(rt: Runtime, args: DesignReviewArgs): Promise<DesignReviewResult> {
  const known = new Set(args.design.pages.map((p) => p.id));
  const pageIds = [...new Set(args.pageIds)].filter((id) => known.has(id)).slice(0, REVIEW_MAX_PAGES);
  const mode: CheckMode = args.context?.mode === 'generation' ? 'generation' : 'edit';
  const measured = await measureDesign(rt, args.projectId, args.design, pageIds);
  const base = args.base;
  const basePages = base ? pageIds.filter((id) => base.pages.some((p) => p.id === id)) : [];
  const before = new Set<string>();
  if (base && basePages.length) {
    for (const [id, { m }] of Object.entries(await measureDesign(rt, args.projectId, base, basePages))) {
      for (const c of pageChecks(rt, base, id, m, mode)) if (c.severity === 'error') before.add(checkKey(c));
    }
  }
  const checks: CheckItem[] = args.checks ? [...args.checks] : [];
  const images: ImagePart[] = [];
  for (const id of pageIds) {
    const { html, m } = measured[id]!;
    if (!args.checks) checks.push(...pageChecks(rt, args.design, id, m, mode));
    const png = await rt.measurer.screenshot(html);
    const name = `review-${args.branch ? `${args.branch}-` : ''}${args.round}-${id}.png`;
    await rt.store.writeProjectFile(args.projectId, `runs/${args.runId}/shots/${name}`, png);
    await rt.store.appendProjectLine(args.projectId, `runs/${args.runId}/shots.jsonl`, { name, pageId: id });
    images.push({ png, detail: 'high', caption: id });
  }

  const newErrors = checks.filter((c) => c.severity === 'error' && !before.has(checkKey(c)));

  const prompt = rt.prompts.load('design_review');
  const review = skillText(rt, 'design-review');
  const design = skillText(rt, 'social-post-design');
  const context = reviewContext(args.context ?? { mode: 'edit', request: args.request });
  const system = assertFilled(rt.prompts.fill(prompt.text, { reviewSkill: review.text, designSkill: design.text, context }), 'design_review prompt');
  const user = [
    `The user's request: ${untrusted(args.request, 'request')}`,
    `Pages to review (screenshots below, in this order): ${pageIds.join(', ')}`,
    `Design outline:\n${untrusted(outlineDesign(args.design), 'design')}`,
    `Measured problems (already known; do not repeat them as findings):\n${untrusted(measuredText(checks, newErrors), 'measured')}`,
  ].join('\n\n');
  const ctx: CallCtx = {
    runId: args.runId, projectId: args.projectId, node: args.node ?? 'design_review', ...(args.branch ? { branch: args.branch } : {}),
    promptVersion: `${prompt.version}+${review.tag}+${design.tag}`, budget: args.budget,
  };
  const { data, cost } = await rt.models.structured(ctx, { schema: DesignReviewLlmSchema, schemaName: 'design_review', system, user, images });
  const findings = data.findings.filter((f) => known.has(f.pageId));
  return { passed: reviewPasses(data.scores, findings, newErrors), scores: data.scores, findings, summary: data.summary, checks, newErrors, images, cost };
}
