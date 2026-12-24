import { checkPageRepeats, checkRoleConsistency, checkStyleSheet, runCompositionChecks, runDesignChecks, runLayoutChecks, type CompositionOpts } from '@vb/checks';
import { findNode } from '@vb/ops';
import { COMPOSITION_FAMILIES, StyleSheetSchema, checkId, walkNodes, type Brief, type CheckItem, type Design, type PageMeasurement, type StyleSheet } from '@vb/schema';
import { platformFor } from '../prompts/vars.ts';
import { measureDesign } from '../renderCtx.ts';
import type { Runtime } from '../runtime.ts';

/** The concept the design was made from, saved by finalize: edits judge the page by its family. */
export const CONCEPT_FILE = 'source/concept.json';
/** The style sheet its slides share, as the carousel was made with it. */
export const STYLE_FILE = 'source/style.json';
/** The sheet from this version of the design on: undoing a new style brings back the sheet before it. */
export const styleFileOf = (version: number) => `source/styles/${version}.json`;

async function readJson<T>(rt: Runtime, projectId: string, rel: string): Promise<T | null> {
  const buf = await rt.store.readProjectFile(projectId, rel);
  if (!buf) return null;
  try { return JSON.parse(buf.toString('utf8')) as T; } catch { return null; }
}

/**
 * The style sheet of the carousel as it is now; null for a design made without one. Colours and fonts are read from the
 * design itself, because the user may have changed them on the canvas. `pending`: the sheet of a change that is not saved yet.
 */
export async function styleSheetOf(rt: Runtime, projectId: string, design: Design, pending: StyleSheet | null = null): Promise<StyleSheet | null> {
  let sheet = pending;
  if (!sheet) {
    const { head, undo } = await rt.store.getProject(projectId);
    for (const v of [head, ...[...undo].reverse()]) {
      const at = StyleSheetSchema.safeParse(await readJson<unknown>(rt, projectId, styleFileOf(v)));
      if (at.success) { sheet = at.data; break; }
    }
    sheet ??= StyleSheetSchema.safeParse(await readJson<unknown>(rt, projectId, STYLE_FILE)).data ?? null;
  }
  return sheet && { ...sheet, theme: design.theme, tokens: design.tokens, fonts: { ...sheet.fonts, ...design.fonts } };
}

/**
 * How an edit's composition checks run: warnings where the user may want it (fill), the design's own family (a big
 * statement may keep its space) and the platform's word budget. A hand-made project has neither.
 */

export async function editCheckOpts(rt: Runtime, projectId: string): Promise<CompositionOpts> {
  const [concept, brief] = await Promise.all([readJson<{ family?: string }>(rt, projectId, CONCEPT_FILE), readJson<Brief>(rt, projectId, 'source/brief.json')]);
  const layout = COMPOSITION_FAMILIES.find((f) => f === concept?.family);
  return { mode: 'edit', ...(layout ? { layout } : {}), ...(brief ? { maxWords: platformFor(rt, brief.platform).maxWords, coreMessage: brief.coreMessage } : {}) };
}

/** Every layout, design and composition check of one measured page. */
export function pageProblems(rt: Runtime, design: Design, pageId: string, m: PageMeasurement, opts: CompositionOpts): CheckItem[] {
  return [...runLayoutChecks(design, pageId, m, rt.brand), ...runDesignChecks(design, pageId, m, rt.brand), ...runCompositionChecks(design, pageId, m, opts)];
}

/**
 * Consistency between slides on an edit is a warning: the user may have asked for that one part only. A carousel with a style
 * sheet is held to it; one without, to the same size for the same role.
 */
export const roleWarnings = (ms: Record<string, PageMeasurement>, design: Design, sheet: StyleSheet | null = null): CheckItem[] => (sheet ? checkStyleSheet(design, ms, sheet) : checkRoleConsistency(ms, design)).map((i) => ({ ...i, severity: 'warning' as const }));

/** A fresh measure of the design: every problem on these pages (all pages when omitted), in page order. */
export async function measuredProblems(rt: Runtime, projectId: string, design: Design, pageIds?: string[]): Promise<CheckItem[]> {
  const ids = design.pages.map((p) => p.id).filter((id) => !pageIds?.length || pageIds.includes(id));
  if (!ids.length) return [];
  const [measured, opts, sheet] = await Promise.all([measureDesign(rt, projectId, design, ids), editCheckOpts(rt, projectId), styleSheetOf(rt, projectId, design)]);
  const ms = Object.fromEntries(ids.map((id) => [id, measured[id]!.m]));
  const role = [...roleWarnings(ms, design, sheet), ...checkPageRepeats(design, 'edit')];
  return ids.flatMap((id) => [...pageProblems(rt, design, id, ms[id]!, opts), ...role.filter((i) => i.pageId === id)]);
}

/** The measured value of a problem, with its unit: "14px", "1.53:1", "0.4%"; empty when there is none. */
export function measuredValue(c: CheckItem): string {
  const m = c.measured;
  if (!m) return '';
  if (m.ratio !== undefined) return c.check === 'contrast' ? `${m.ratio}:1` : `${m.ratio}×`;
  if (m.percent !== undefined) return `${m.percent}%`;
  if (m.px !== undefined) return c.check === 'wordBudget' ? `${m.px} words` : `${m.px}px`;
  return '';
}

/** One problem for the agent: `id · name · problem · measured` (SYSTEM-CHANGES §10). */
export function problemLine(c: CheckItem): string {
  return [c.nodeId, c.nodeName, `${c.check} ${c.severity}: ${c.message}`, measuredValue(c)].filter(Boolean).join(' · ').replace(/\s+/g, ' ');
}

/** Words that name each kind of problem in a user's message. */
const KIND_WORDS: Partial<Record<CheckItem['check'], RegExp>> = {
  overflow: /\bcut(ting)?[\s-]?(off|out)\b|\bclipp?(ed|ing)\b|\boverflow|\bspill|\btruncat|\bcropped\b|\b(off|past|over|outside) the (page|edge|side)/i,
  margin: /\bmargins?\b|too close to the (edge|side)|\b(off|past|over|outside) the (page|edge|side)/i,
  footerClear: /\b(into|over|on|touch\w*|cover\w*|overlap\w*) the footer\b/i,
  overlap: /\boverlap|\bon top of\b|\bcollid|\bcover(s|ed|ing)\b/i,
  groupOverlap: /\boverlap|\bon top of\b|\bcollid|\bcover(s|ed|ing)\b/i,
  textSize: /\btoo small\b|\btiny\b|\bunreadable\b|\billegible\b|\bhard to read\b|\bcan'?t read\b/i,
  contrast: /\bcontrast\b|\bunreadable\b|\billegible\b|\bhard to (read|see)\b|\bcan'?t (read|see)\b|\btoo (faint|pale)\b/i,
  squashed: /\bsquash|\bsqueez|\bflatten|\bcrushed\b/i,
  widow: /\bwidows?\b|\borphans?\b|\b(one|single|lonely|last) word\b|\balone on\b|\blast line\b/i,
  alignment: /\bmisalign|\b(not|isn'?t|aren'?t) (aligned|lined up|straight|cent(er|re)d)\b|\boff[\s-]cent(er|re)\b|\bfix\b.*\balign/i,
  typeScale: /\btype scale\b/i,
  roleConsistency: /\binconsistent\b|\b(different|same|uneven|mismatch\w*) (font |text |type )?(sizes?|weights?)\b/i,
  lineThrough: /\bline\b[^.?!]*\b(through|across|over|behind|cross\w*|touch\w*)\b/i,
  coverItems: /\bgives? (it|everything|the answers?) away\b|\bcover\b.*\b(list|items|every)/i,
  pageRepeat: /\brepeat|\bsame (page|text|list|content)\b|\bduplicat/i,
  bareLines: /\b(bars?|lines?)\b[^.?!]*\b(instead of|in place of|no) (text|words|writing)\b|\bplaceholders?\b/i,
  emptyRows: /\bempty (rows?|steps?|items?)\b|\bmissing text\b|\bno text\b/i,
  typeRatio: /\bheadline\b.*\btoo small\b/i,
  wordBudget: /\btoo (many words|much text|wordy)\b/i,
};
/** Space is a problem only when the user wants it gone ("leave more empty space" is not a problem to fix). */
const SPACE = /\b(empty|blank|unused|dead|white ?space|gaps?|space)\b/i;
const WANTS_IT_GONE = /\b(fix|fill|use|remove|close|reduce|tighten|shrink|get rid|too (much|big|large|wide))\b/i;
const FIX_ALL = /\b(fix|solve|clear|repair|sort out)\b[^.?!]*\b(problems?|issues?|warnings?|errors?|checks?)\b/i;

/** A panel with little in it: "hollow", "the cards look too empty". */
const HOLLOW = /\bhollow\b|\b(too |look\w* |half[\s-]?)empty\b|\bempty (cards?|panels?|boxe?s?)\b/i;

const names = (message: string, kind: CheckItem['check']) => {
  if (kind === 'fill' || kind === 'largestGap') return SPACE.test(message) && WANTS_IT_GONE.test(message);
  if (kind === 'hollowPanel') return HOLLOW.test(message);
  return KIND_WORDS[kind]?.test(message) ?? false;
};

/** The most problems one request is held to. */
const MAX_NAMED = 20;

/** Whether the message could name a measured problem at all: measuring every page is skipped when it cannot. */
export const mayNameProblem = (message: string): boolean =>
  FIX_ALL.test(message) || (SPACE.test(message) && WANTS_IT_GONE.test(message)) || HOLLOW.test(message) || Object.values(KIND_WORDS).some((re) => re!.test(message));

/**
 * The measured problems a request is about: the ones picked in the app (by check id), else the ones its words name. A
 * part the message names, or the selected part, narrows them down when it has such a problem.
 */
export function namedProblems(message: string, items: CheckItem[], opts: { picked?: string[]; design?: Design; selection?: string | null } = {}): CheckItem[] {
  if (opts.picked?.length) {
    const want = new Set(opts.picked);
    return items.filter((i) => want.has(checkId(i))).slice(0, MAX_NAMED);
  }
  const text = message.replace(/\s+/g, ' ');
  const lower = text.toLowerCase();
  const quoted = items.filter((i) => lower.includes(i.message.toLowerCase()));
  if (quoted.length) return quoted;
  let hits = items.filter((i) => names(text, i.check));
  if (!hits.length && FIX_ALL.test(text)) hits = items.filter((i) => i.severity === 'error' || /\bwarnings?\b/i.test(text));
  const named = hits.filter((i) => i.nodeName.length > 2 && i.nodeName !== 'Page' && lower.includes(i.nodeName.toLowerCase()));
  if (named.length) return named.slice(0, MAX_NAMED);
  const node = opts.design && opts.selection ? findNode(opts.design, opts.selection)?.node : undefined;
  if (node) {
    const inside = new Set([...walkNodes(node)].map((n) => n.id));
    const selected = hits.filter((i) => inside.has(i.nodeId));
    if (selected.length) return selected.slice(0, MAX_NAMED);
  }
  return hits.slice(0, MAX_NAMED);
}

const PLACED = /^(move|position|frame|size|style\.(width|height|max-width|left|right|top|bottom|transform|margin|font-size))/;
const HELD_BY: Partial<Record<CheckItem['check'], RegExp>> = {
  margin: PLACED, overflow: PLACED, footerClear: PLACED, overlap: PLACED, groupOverlap: PLACED, largestGap: PLACED, hollowPanel: PLACED, squashed: PLACED,
  lineThrough: PLACED, textSize: /^style\.font-size/, contrast: /^(style\.color|color)$/,
};

/** The problem sits on a field the user edited by hand: locks stop the agent from changing it, so only the user can fix it. */
export function heldByHand(design: Design, c: CheckItem): boolean {
  const locked = (findNode(design, c.nodeId)?.node as { locked?: string[] } | undefined)?.locked ?? [];
  return locked.some((path) => HELD_BY[c.check]?.test(path));
}
