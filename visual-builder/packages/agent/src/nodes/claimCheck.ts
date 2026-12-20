import { createHash } from 'node:crypto';
import { checkMustInclude, parseNumbers, sameNumber, type NumberLike } from '@vb/checks';
import {
  ClaimCheckLlmSchema, ClaimReportSchema, openClaims, untrusted,
  type Brief, type ClaimCheckLlm, type ClaimReport, type ClaimReportText, type CostEntry, type Design, type Fact, type Source,
} from '@vb/schema';
import type { GraphState, NodeCtx } from '../graph/types.ts';
import type { RunBudget } from '../models/budget.ts';
import type { Runtime } from '../runtime.ts';
import { claimTexts, footerNoteId, type ClaimText } from './claimTexts.ts';

export const CLAIMS_FILE = 'checks/claims.json';
const ACCEPTED_FILE = 'checks/claims-accepted.json';
const NOT_CHECKED = 'Not checked: the model gave no answer. Try again, or read it yourself and accept it.';

type Verdict = Pick<ClaimReportText, 'verdict' | 'reason' | 'suggestion' | 'by'>;
type Accepted = { partId: string; text: string };

async function readJson<T>(rt: Runtime, projectId: string, rel: string): Promise<T | null> {
  const buf = await rt.store.readProjectFile(projectId, rel);
  if (!buf) return null;
  try { return JSON.parse(buf.toString('utf8')) as T; } catch { return null; }
}

/** "1", "02.", "Step 3", "#4": a text that is only a list number. */
const LIST_NUMBER = /^(?:step|day|part|tip|no\.?|#)?\s*0?(\d{1,2})[.):]?$/i;
/** "1. Dim the lights": a list number in front of a text. */
const LEADING_NUMBER = /^0?(\d{1,2})[.)]\s+(?=\S)/;
/** "Continue to Step 2", "See page 3": pointing at a step or page of the design itself. */
const POINTER = /\b(?:steps?|pages?|parts?|slides?|tips?)\s+(\d{1,2})\b/gi;
/** "2/5": a page marker. */
const PAGE_MARKER = /^\d{1,2}\s*\/\s*(\d{1,2})$/;

/** Whether the list numbers on a design count up from 1 (two or more): then they number the items and state nothing. */
function countsUp(texts: ClaimText[]): boolean {
  const n = [...new Set(texts.flatMap((t) => { const m = LIST_NUMBER.exec(t.text) ?? LEADING_NUMBER.exec(t.text); return m ? [Number(m[1])] : []; }))].sort((a, b) => a - b);
  return n.length >= 2 && n.every((v, i) => v === i + 1);
}

/**
 * The numbers a text states: without list numbers, page markers, the count of the brief's items ("4 habits") and, in a
 * source line or footer note, the numbers of the sources' own names and dates ("Sonar survey, 2026").
 */
export function statedNumbers(t: ClaimText, ctx: { listed: boolean; items: number; pages: number; sources?: string }): NumberLike[] {
  const marker = PAGE_MARKER.exec(t.text);
  if (marker && Number(marker[1]) === ctx.pages) return [];
  if (ctx.listed && LIST_NUMBER.test(t.text)) return [];
  const credit = t.role === 'source' || t.partId === footerNoteId(t.pageId) ? parseNumbers(ctx.sources ?? '') : [];
  const last = Math.max(ctx.items, ctx.pages);
  const said = (ctx.listed ? t.text.replace(LEADING_NUMBER, '') : t.text).replace(POINTER, (m, n: string) => (Number(n) <= last ? ' ' : m));
  return parseNumbers(said)
    .filter((n) => !(ctx.items >= 2 && !n.unit && n.value === ctx.items) && !credit.some((c) => !c.unit && !n.unit && c.value === n.value));
}

const WORD_NUMBERS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
/** A quote with its small numbers as digits, so "1 hour" on the page matches "one hour" in the source. */
const withDigits = (q: string) => q.replace(new RegExp(`\\b(${WORD_NUMBERS.join('|')})\\b`, 'gi'), (w) => String(WORD_NUMBERS.indexOf(w.toLowerCase()) + 1));

/**
 * The verdicts code can give before any model call (SYSTEM-CHANGES §7): a number in a text with no fact link is
 * unsupported; a number in a linked text that is missing from its facts' quotes is overstated. Null: the model judges it.
 */
export function numberVerdict(t: ClaimText, stated: NumberLike[], approved: Fact[]): Verdict | null {
  // Dots, dashes, arrows: no words, so nothing is stated.
  if (!/[\p{L}\p{N}]/u.test(t.text)) return { verdict: 'framing', by: 'code', reason: 'has no words' };
  if (!stated.length) return null;
  const inQuote = (n: NumberLike, facts: Fact[]) => facts.find((f) => [...parseNumbers(f.quote), ...parseNumbers(withDigits(f.quote))].some((q) => sameNumber(n, q)));
  const linked = t.block ? approved : approved.filter((f) => t.factIds.includes(f.id));
  const missing = stated.filter((n) => !inQuote(n, linked));
  if (!missing.length) return null;
  const raw = missing.map((n) => n.raw).join(', ');
  if (linked.length && !t.block) {
    return { verdict: 'overstated', by: 'code', reason: `${raw} is not in the quote of the fact it is marked with`, suggestion: `The source says: "${linked[0]!.quote}"` };
  }
  const other = inQuote(missing[0]!, approved);
  return {
    verdict: 'unsupported', by: 'code', reason: t.block ? `${raw} is in no approved fact` : `${raw} has no approved fact behind it`,
    suggestion: other ? `An approved fact has this number: "${other.claim}". Use its wording, or accept the text.` : 'Take the number out, or accept the text if you know it is right.',
  };
}

/** A source's own words about itself, with the year apart from its date. */
const sourceName = (s: Source): string[] => [s.publisher, s.title, s.label, s.publishedAt?.slice(0, 10), s.publishedAt?.slice(0, 4)].filter((x): x is string => !!x);

const textKey = (t: Pick<ClaimText, 'text' | 'factIds'>) => JSON.stringify([t.text, [...t.factIds].sort()]);

/** The checked words of one design, with what the user accepted, or null when nothing was checked yet. */
export async function readClaimReport(rt: Runtime, projectId: string): Promise<ClaimReport | null> {
  const parsed = ClaimReportSchema.safeParse(await readJson(rt, projectId, CLAIMS_FILE));
  return parsed.success ? parsed.data : null;
}

const readAccepted = async (rt: Runtime, projectId: string): Promise<Accepted[]> => (await readJson<Accepted[]>(rt, projectId, ACCEPTED_FILE)) ?? [];

export type ClaimCheckArgs = { projectId: string; runId: string; design: Design; budget?: RunBudget };

/**
 * Checks every text of the design against the approved facts and writes checks/claims.json. Code judges numbers; the
 * cheap model judges the rest. A text whose words and facts did not change keeps its verdict, so a check after a small
 * edit asks only about what is new, and one after no text change costs nothing. It never throws for a model failure:
 * what could not be checked counts as unsupported, so it cannot slip through an export.
 */
export async function claimCheck(rt: Runtime, args: ClaimCheckArgs): Promise<{ report: ClaimReport; costs: CostEntry[] }> {
  const { projectId, design } = args;
  const [brief, factsFile, sources, before, accepted] = await Promise.all([
    readJson<Brief>(rt, projectId, 'source/brief.json'), readJson<{ facts: Fact[] }>(rt, projectId, 'source/facts.json'),
    readJson<Source[]>(rt, projectId, 'source/source.json'), readClaimReport(rt, projectId), readAccepted(rt, projectId),
  ]);
  const approved = (factsFile?.facts ?? []).filter((f) => f.approved);
  const items = brief?.items ?? [];
  const mustInclude = brief?.mustInclude ?? [];
  const basis = createHash('sha256').update(JSON.stringify([approved.map((f) => [f.id, f.claim, f.quote]), items, mustInclude])).digest('hex').slice(0, 16);
  const prev = before?.basis === basis ? before : null;

  const texts = claimTexts(design);
  const ctx = { listed: countsUp(texts), items: items.length, pages: design.pages.length, sources: (sources ?? []).flatMap(sourceName).join(' ') };
  const known = new Map((prev?.texts ?? []).filter((t) => t.by === 'model').map((t) => [textKey(t), t]));
  const verdicts = new Map<string, Verdict>();
  for (const t of texts) {
    const old = known.get(textKey(t));
    const v = numberVerdict(t, statedNumbers(t, ctx), approved)
      ?? (old ? { verdict: old.verdict, reason: old.reason, by: 'model' as const, ...(old.suggestion ? { suggestion: old.suggestion } : {}) } : null);
    if (v) verdicts.set(t.partId, v);
  }
  const ask = texts.filter((t) => !verdicts.has(t.partId));
  const sameWords = !!prev && JSON.stringify(prev.texts.map((t) => t.text).sort()) === JSON.stringify(texts.map((t) => t.text).sort());

  const costs: CostEntry[] = [];
  let missingItems = sameWords ? prev.missingItems : [];
  if (texts.length && (ask.length || (items.length && !sameWords))) {
    const answer = await askModel(rt, args, { texts, ask, approved, items, mustInclude, sources: sources ?? [] }).catch((e: unknown) => {
      console.error('[claim_check]', e instanceof Error ? e.message : e);
      return null;
    });
    if (answer) {
      costs.push(answer.cost);
      const wanted = new Set(ask.map((t) => t.partId));
      for (const v of answer.data.texts) {
        if (!wanted.has(v.partId) || verdicts.has(v.partId)) continue;
        verdicts.set(v.partId, { verdict: v.verdict, reason: v.reason, by: 'model', ...(v.suggestion?.trim() ? { suggestion: v.suggestion.trim() } : {}) });
      }
      const real = new Set(items);
      missingItems = answer.data.missingItems.filter((x) => real.has(x));
    }
  }

  const isAccepted = (t: ClaimText) => accepted.some((a) => a.partId === t.partId && a.text === t.text);
  const report: ClaimReport = {
    version: design.version, at: new Date().toISOString(), basis,
    texts: texts.map(({ block: _block, ...t }) => ({ ...t, ...(verdicts.get(t.partId) ?? { verdict: 'unsupported' as const, reason: NOT_CHECKED, by: 'none' as const }), accepted: isAccepted({ ...t, block: false }) })),
    missingItems, mustIncludeMissing: mustInclude.filter((term) => checkMustInclude(design, [term]).length > 0),
  };
  await rt.store.writeProjectFile(projectId, CLAIMS_FILE, JSON.stringify(report, null, 2));
  return { report, costs };
}

async function askModel(rt: Runtime, args: ClaimCheckArgs, input: {
  texts: ClaimText[]; ask: ClaimText[]; approved: Fact[]; items: string[]; mustInclude: string[]; sources: Source[];
}): Promise<{ data: ClaimCheckLlm; cost: CostEntry }> {
  const prompt = rt.prompts.load('claim_check');
  const list = (xs: string[]) => xs.map((x) => `- ${x}`).join('\n') || '(none)';
  const names = input.sources.map((s) => sourceName(s).join(', ')).filter(Boolean);
  const user = [
    `Every text on the design, one JSON object per line:\n${untrusted(input.texts.map((t) => JSON.stringify({ partId: t.partId, name: t.name, role: t.role ?? null, factIds: t.factIds, text: t.text })).join('\n'), 'design_texts')}`,
    `Return a verdict for these parts only (code has judged the others): ${input.ask.map((t) => t.partId).join(', ') || 'none'}.`,
    `Approved facts:\n${untrusted(list(input.approved.map((f) => `${f.id}: ${f.claim} (quote: "${f.quote}")`)), 'facts')}`,
    names.length ? `Sources these facts come from:\n${untrusted(list(names), 'sources')}` : '',
    `Brief items:\n${untrusted(list(input.items), 'brief_items')}`,
    `mustInclude terms:\n${untrusted(list(input.mustInclude), 'must_include')}`,
  ].filter(Boolean).join('\n\n');
  return rt.models.structured(
    { runId: args.runId, projectId: args.projectId, node: 'claim_check', promptVersion: prompt.version, budget: args.budget },
    { schema: ClaimCheckLlmSchema, schemaName: 'claim_check', system: prompt.text, user },
  );
}

/** The user accepts a text as it is (or takes that back). It counts for these words only: an edit needs a new look. */
export async function acceptClaim(rt: Runtime, projectId: string, partId: string, accept: boolean): Promise<ClaimReport | null> {
  const report = await readClaimReport(rt, projectId);
  const text = report?.texts.find((t) => t.partId === partId);
  if (!report || !text) return null;
  const rest = (await readAccepted(rt, projectId)).filter((a) => !(a.partId === partId && a.text === text.text));
  await rt.store.writeProjectFile(projectId, ACCEPTED_FILE, JSON.stringify(accept ? [...rest, { partId, text: text.text }] : rest, null, 2));
  text.accepted = accept;
  await rt.store.writeProjectFile(projectId, CLAIMS_FILE, JSON.stringify(report, null, 2));
  return report;
}

const MAX_NAMED = 3;
const clip = (t: string) => (t.length > 60 ? `${t.slice(0, 59)}…` : t);

/** What the chat says about the words after a check; null when nothing needs the user. */
export function claimNote(report: ClaimReport): string | null {
  const open = openClaims(report);
  const unread = open.filter((t) => t.by === 'none');
  if (open.length && unread.length === open.length) return 'The words could not be checked against the facts just now; they are checked again when you export.';
  const lines: string[] = [];
  if (open.length) {
    const shown = open.filter((t) => t.by !== 'none').slice(0, MAX_NAMED).map((t) => `- "${clip(t.text)}": ${t.reason}`);
    lines.push(`Before you export, edit or accept ${open.length === 1 ? 'this text' : `these ${open.length} texts`}:`, ...shown, ...(open.length > shown.length ? [`- and ${open.length - shown.length} more`] : []));
  }
  if (report.missingItems.length) lines.push(`Not on the design: ${report.missingItems.map((x) => `"${clip(x)}"`).join(', ')}.`);
  return lines.length ? lines.join('\n') : null;
}

/** The graph's last step: checks the words of the design finalize just saved, and tells the user what needs them. */
export async function claimCheckNode(rt: Runtime, s: GraphState, ctx: NodeCtx = {}): Promise<Partial<GraphState>> {
  const id = s.chosenConceptId;
  if (!id || !s.branches[id]?.design) return {}; // nothing was saved
  // The design is saved by now, so a check that breaks must not fail the run. The export checks again.
  const checked = await rt.store.loadDesign(s.projectId)
    .then((design) => claimCheck(rt, { projectId: s.projectId, runId: s.runId, design, budget: ctx.budget }))
    .catch((e: unknown) => { console.error('[claim_check]', e); return null; });
  if (!checked) return {};
  const { report, costs } = checked;
  const note = claimNote(report);
  if (note) ctx.sink?.emit({ type: 'message_delta', text: `\n\n${note}` });
  return { costs };
}
