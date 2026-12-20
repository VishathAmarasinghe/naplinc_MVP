import {
  DesignLlmSchema, FixLlmSchema, MAX_FIX_ROUNDS, untrusted,
  type CheckItem, type CostEntry, type DesignDraft, type DesignFinding, type DesignLlm,
} from '@vb/schema';
import { headlineOf } from '@vb/converter';
import type { BranchState, GraphState, NodeCtx } from '../graph/types.ts';
import type { ImagePart } from '../models/messages.ts';
import { measuredText } from '../review/designReview.ts';
import type { Runtime } from '../runtime.ts';
import { designProblems, designSystemPrompt, draftHtml, layoutPlanText, runContext, toDraftPages } from './design.ts';

export type FixInput = {
  /** Fix round, 1 … MAX_FIX_ROUNDS. */
  round: number;
  /** The pages to redo, in page order; the other pages are kept as they are. */
  pageIds: string[];
  /** Measured check items on those pages (errors and warnings). */
  items: CheckItem[];
  /** Review findings on those pages. */
  findings: DesignFinding[];
  /** Screenshots of those pages, with the real footer. */
  images: ImagePart[];
};

export type FixResult = { draft: DesignDraft; changes: string[]; notFixed: { id: string; reason: string }[]; costs: CostEntry[] };

const findingLine = (f: DesignFinding) =>
  `- ${f.priority} ${f.pageId}${f.partId ? ` ${f.partId}` : ''}: ${f.problem} Fix: ${f.fix}${f.needsUser ? ' (needsUser)' : ''}`;

/** The returned pages put in place of the pages asked for (ids kept), in order; pages the model left out stay as they were. */
function replacePages(draft: DesignDraft, pageIds: string[], pages: DesignLlm['pages']): DesignDraft['pages'] {
  const fresh = toDraftPages(pages.slice(0, pageIds.length));
  const byId = new Map(pageIds.map((id, i) => [id, fresh[i]]));
  return draft.pages.map((p) => {
    const next = byId.get(p.id);
    return next ? { ...next, id: p.id, ...(next.block && p.headline ? { headline: p.headline } : {}) } : p;
  });
}

/** The headline a fallback page keeps: the one the page already shows, else the concept's (first page) or the page plan's. */
function keptHeadline(page: DesignDraft['pages'][number], b: BranchState, index: number): NonNullable<DesignDraft['pages'][number]['headline']> | undefined {
  const shown = page.headline ?? (page.html ? headlineOf(page.html) : null);
  if (shown) return shown;
  const text = index === 0 ? b.concept.headline : b.draft?.pagePlan?.[index]?.message;
  return text ? { text, factIds: [] } : undefined;
}

async function saveDraft(rt: Runtime, s: GraphState, conceptId: string, pages: DesignDraft['pages']): Promise<void> {
  await rt.store.writeProjectFile(s.projectId, `concepts/${conceptId}/design.html`, draftHtml(pages));
  await rt.store.writeProjectFile(s.projectId, `concepts/${conceptId}/layout-plan.md`, layoutPlanText(pages));
}

const approvedIds = (s: GraphState) => new Set(s.facts.filter((f) => f.approved).map((f) => f.id));

/**
 * One fix round (SYSTEM-CHANGES §6): design.md + fix.md, with each page's HTML and layoutPlan, the measured check items,
 * the review findings and the screenshots. Returns the draft with the fixed pages in place and the round number set.
 */
export async function fixNode(rt: Runtime, s: GraphState, b: BranchState, input: FixInput, ctx: NodeCtx = {}): Promise<FixResult> {
  const draft = b.draft!;
  const system = designSystemPrompt(rt, 'fix', {
    platform: s.brief?.platform ?? s.input.platform, concept: b.concept, blocks: draft.pages.some((p) => p.block),
    vars: { round: String(input.round), maxRounds: String(MAX_FIX_ROUNDS) },
  });
  const run = await runContext(rt, s, b);
  const targets = input.pageIds.map((id) => draft.pages.find((p) => p.id === id)).filter((p): p is DesignDraft['pages'][number] => !!p);
  const cover = draft.pages[0]!;
  const styleRef = draft.pages.length > 1 && !input.pageIds.includes(cover.id)
    ? [`Style reference (the cover; keep the pages consistent with it):\n${untrusted(draftHtml([cover]), 'cover_html')}`] : [];
  const user = [
    run.text,
    ...styleRef,
    ...targets.map((p) => [
      `Page ${p.id}: current HTML:\n${untrusted(draftHtml([p]), `page_${p.id}_html`)}`,
      `Page ${p.id}: your previous layoutPlan:\n${untrusted(p.layoutPlan ?? '(none)', `page_${p.id}_plan`)}`,
    ].join('\n\n')),
    `Check report (measured on the rendered pages):\n${untrusted(measuredText(input.items), 'measured')}`,
    `Review findings:\n${untrusted(input.findings.map(findingLine).join('\n') || 'none', 'review')}`,
    `Fix round ${input.round} of ${MAX_FIX_ROUNDS}. Return ${targets.length === 1 ? 'the page' : `the pages in this order: ${targets.map((p) => p.id).join(', ')}`}.${input.images.length ? ` Screenshots below: ${input.images.map((i) => i.caption).join(', ')}.` : ''}`,
  ].join('\n\n');
  const { data, cost } = await rt.models.structured(
    { runId: s.runId, projectId: s.projectId, node: 'fix', branch: b.conceptId, promptVersion: system.version, budget: ctx.budget },
    { schema: FixLlmSchema, schemaName: 'fix', system: system.text, user, images: [...run.images, ...input.images], check: designProblems },
  );
  const pages = replacePages(draft, targets.map((p) => p.id), data.pages);
  const approved = approvedIds(s);
  const next: DesignDraft = {
    ...draft, pages, round: input.round,
    approach: pages.some((p) => p.block) ? (pages.every((p) => p.block) ? 'block' : draft.approach) : 'free',
    usedFactIds: [...new Set([...draft.usedFactIds, ...data.usedFactIds])].filter((id) => approved.has(id)),
  };
  await saveDraft(rt, s, b.conceptId, pages);
  return { draft: next, changes: data.changes, notFixed: data.notFixed, costs: [cost] };
}

/** The fallback must be a smart block: a page given as html goes back through the one repair call. */
function fallbackProblems(d: DesignLlm): string | null {
  const base = designProblems(d);
  if (base) return base;
  const html = d.pages.findIndex((p) => !p.blockJson || p.blockJson.trim() === '' || p.blockJson.trim() === 'null');
  return html >= 0 ? `pages.${html}: the fallback is one smart block: give blockJson and set html to null` : null;
}

/**
 * The fallback after two failed fix rounds (SYSTEM-CHANGES §6): design.md + fallback.md with the concept forced to
 * `approach: block`, one call per page asked for. Returns the draft with those pages as smart blocks, each under the
 * headline the page had; code stretches the block over the rest of the page.
 */
export async function fallbackNode(rt: Runtime, s: GraphState, b: BranchState, input: { pageIds: string[] }, ctx: NodeCtx = {}): Promise<FixResult> {
  const draft = b.draft!;
  const concept = { ...b.concept, approach: 'block' as const };
  const system = designSystemPrompt(rt, 'fallback', { platform: s.brief?.platform ?? s.input.platform, concept });
  const run = await runContext(rt, s, { ...b, concept });
  const plan = draft.pagePlan ?? [];
  const costs: CostEntry[] = [];
  let pages = draft.pages;
  const used = new Set(draft.usedFactIds);
  for (const id of input.pageIds) {
    const index = pages.findIndex((p) => p.id === id);
    if (index < 0) continue;
    const entry = plan[index];
    const headline = keptHeadline(pages[index]!, b, index);
    const ask = [
      entry ? `Give page ${index + 1} of ${pages.length} (role ${entry.role}: ${entry.message}) as one smart block.` : 'Give the page as one smart block.',
      headline ? `Code draws this headline above the block, so the block does not repeat it: ${untrusted(headline.text, 'headline')}` : '',
    ].filter(Boolean).join('\n');
    const { data, cost } = await rt.models.structured(
      { runId: s.runId, projectId: s.projectId, node: 'fallback', branch: b.conceptId, promptVersion: system.version, budget: ctx.budget },
      { schema: DesignLlmSchema, schemaName: 'fallback', system: system.text, user: `${run.text}\n\n${ask}`, images: run.images, check: fallbackProblems },
    );
    costs.push(cost);
    data.usedFactIds.forEach((f) => used.add(f));
    pages = replacePages({ ...draft, pages }, [id], data.pages).map((p) => (p.id === id && p.block && headline ? { ...p, headline } : p));
  }
  const approved = approvedIds(s);
  const next: DesignDraft = {
    ...draft, pages, approach: pages.every((p) => p.block) ? 'block' : draft.approach,
    usedFactIds: [...used].filter((f) => approved.has(f)),
  };
  await saveDraft(rt, s, b.conceptId, pages);
  return { draft: next, changes: [], notFixed: [], costs };
}
