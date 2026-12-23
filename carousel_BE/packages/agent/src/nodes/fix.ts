import {
  DesignLlmSchema, FixLlmSchema, MAX_FIX_ROUNDS, ReviseLlmSchema, untrusted,
  type CheckItem, type CostEntry, type DesignDraft, type DesignFinding, type DesignLlm, type ReviseLlm,
} from '@vb/schema';
import { headlineOf } from '@vb/converter';
import type { BranchState, GraphState, NodeCtx } from '../graph/types.ts';
import type { ImagePart } from '../models/messages.ts';
import { measuredText } from '../review/designReview.ts';
import type { Runtime } from '../runtime.ts';
import { designProblems, designSystemPrompt, draftHtml, layoutPlanText, runContext, toDraftPages } from './design.ts';

export type FixInput = {
  /** Fix round, 1 … maxRounds. */
  round: number;
  /** Fix rounds this branch may use (MAX_FIX_ROUNDS, one fewer after the self-critique). */
  maxRounds?: number;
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
export function replacePages(draft: DesignDraft, pageIds: string[], pages: DesignLlm['pages']): DesignDraft['pages'] {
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
  const maxRounds = input.maxRounds ?? MAX_FIX_ROUNDS;
  const system = designSystemPrompt(rt, 'fix', {
    platform: s.brief?.platform ?? s.input.platform, concept: b.concept, blocks: draft.pages.some((p) => p.block), carousel: s.input.format === 'carousel',
    vars: { round: String(input.round), maxRounds: String(maxRounds) },
  });
  const run = await runContext(rt, s, b);
  const targets = input.pageIds.map((id) => draft.pages.find((p) => p.id === id)).filter((p): p is DesignDraft['pages'][number] => !!p);
  const cover = draft.pages[0]!;
  // A content page follows the other content pages' layout and sizes, and only the cover's style (vb4 P7.1).
  const sibling = draft.pages.slice(1).find((p) => !input.pageIds.includes(p.id));
  const styleRef = [
    ...(draft.pages.length > 1 && !input.pageIds.includes(cover.id)
      ? [`Style reference (the cover: match its fonts, colours and line work, not its layout or sizes):\n${untrusted(draftHtml([cover]), 'cover_html')}`] : []),
    ...(sibling && input.pageIds.some((id) => id !== cover.id)
      ? [`Layout reference (content page ${sibling.id}, which is not being fixed: the content pages share its zones and its size per role):\n${untrusted(draftHtml([sibling]), 'content_page_html')}`] : []),
  ];
  const messageOf = (id: string) => draft.pagePlan?.[draft.pages.findIndex((p) => p.id === id)]?.message;
  const user = [
    run.text,
    ...styleRef,
    ...targets.map((p) => [
      ...(messageOf(p.id) ? [`Page ${p.id}: the one message it carries: ${messageOf(p.id)}`] : []),
      `Page ${p.id}: current HTML:\n${untrusted(draftHtml([p]), `page_${p.id}_html`)}`,
      `Page ${p.id}: your previous layoutPlan:\n${untrusted(p.layoutPlan ?? '(none)', `page_${p.id}_plan`)}`,
    ].join('\n\n')),
    `Check report (measured on the rendered pages):\n${untrusted(measuredText(input.items), 'measured')}`,
    `Review findings:\n${untrusted(input.findings.map(findingLine).join('\n') || 'none', 'review')}`,
    `Fix round ${input.round} of ${maxRounds}. Return ${targets.length === 1 ? 'the page' : `the pages in this order: ${targets.map((p) => p.id).join(', ')}`}.${input.images.length ? ` Screenshots below: ${input.images.map((i) => i.caption).join(', ')}.` : ''}`,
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

/** A block is laid out by code over the whole page, so words would land anywhere on a picture behind it. */
function withoutPicture(layers: DesignDraft['pages'][number]['background']): DesignDraft['pages'][number]['background'] {
  if (!layers.some((l) => l.type === 'image')) return layers;
  const base = layers.filter((l) => l.type === 'solid' || l.type === 'gradient');
  return base.length ? base : [{ type: 'solid', color: '$bg' }];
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
    pages = replacePages({ ...draft, pages }, [id], data.pages).map((p) => (p.id === id && p.block ? { ...p, background: withoutPicture(p.background), ...(headline ? { headline } : {}) } : p));
  }
  const approved = approvedIds(s);
  const next: DesignDraft = {
    ...draft, pages, approach: pages.every((p) => p.block) ? 'block' : draft.approach,
    usedFactIds: [...used].filter((f) => approved.has(f)),
  };
  await saveDraft(rt, s, b.conceptId, pages);
  return { draft: next, changes: [], notFixed: [], costs };
}

export type ReviseResult = { verdict: 'keep' | 'revise'; critique: string[]; draft: DesignDraft; costs: CostEntry[] };

/** A revise answer needs the revised page; the page itself goes through the same block checks as a design. */
function reviseProblems(d: ReviseLlm): string | null {
  if (d.verdict === 'revise' && !d.pages.length) return 'verdict is revise but pages is empty: return the whole revised page, or set verdict to keep';
  return d.pages.length ? designProblems({ pages: d.pages, usedFactIds: d.usedFactIds }) : null;
}

/**
 * The self-critique (vb4 P2.6): design.md + revise.md, with each page's HTML and layoutPlan, the concept and its
 * direction, the measured problems (errors and warnings) and a screenshot per page with the real footer. On revise the
 * returned pages replace the old ones; code decides afterwards whether to keep them.
 */
export async function reviseNode(rt: Runtime, s: GraphState, b: BranchState, input: { items: CheckItem[]; images: ImagePart[] }, ctx: NodeCtx = {}): Promise<ReviseResult> {
  const draft = b.draft!;
  const system = designSystemPrompt(rt, 'revise', { platform: s.brief?.platform ?? s.input.platform, concept: b.concept, carousel: s.input.format === 'carousel', blocks: draft.pages.some((p) => p.block), theme: draft.theme });
  const run = await runContext(rt, s, b);
  const user = [
    run.text,
    ...draft.pages.map((p) => [
      `Page ${p.id}: current HTML:\n${untrusted(draftHtml([p]), `page_${p.id}_html`)}`,
      `Page ${p.id}: your layoutPlan:\n${untrusted(p.layoutPlan ?? '(none)', `page_${p.id}_plan`)}`,
    ].join('\n\n')),
    `Measured problems (errors must be fixed; warnings are hints):\n${untrusted(measuredText(input.items) || 'none', 'measured')}`,
    `Look at ${draft.pages.length === 1 ? 'the page' : `the pages in this order: ${draft.pages.map((p) => p.id).join(', ')}`}.${input.images.length ? ` Screenshot below: ${input.images.map((i) => i.caption).join(', ')}.` : ''}`,
  ].join('\n\n');
  const { data, cost } = await rt.models.structured(
    { runId: s.runId, projectId: s.projectId, node: 'revise', branch: b.conceptId, promptVersion: system.version, budget: ctx.budget },
    { schema: ReviseLlmSchema, schemaName: 'revise', system: system.text, user, images: [...run.images, ...input.images], check: reviseProblems },
  );
  const critique = data.critique.map((x) => x.trim()).filter(Boolean).slice(0, 6);
  if (data.verdict === 'keep' || !data.pages.length) return { verdict: 'keep', critique, draft, costs: [cost] };
  const ids = draft.pages.map((p) => p.id);
  const pages = replacePages(draft, ids, data.pages);
  const approved = approvedIds(s);
  const next: DesignDraft = {
    ...draft, pages,
    approach: pages.every((p) => p.block) ? 'block' : 'free',
    usedFactIds: [...new Set([...draft.usedFactIds, ...data.usedFactIds])].filter((id) => approved.has(id)),
  };
  return { verdict: 'revise', critique, draft: next, costs: [cost] };
}
