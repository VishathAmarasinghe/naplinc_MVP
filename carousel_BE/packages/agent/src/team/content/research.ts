import { RESEARCH_LIMITS, ResearchArgsSchema, ResearchLlmSchema, untrusted, type FactsLlm, type ResearchArgs, type ResearchLlm, type Source } from '@vb/schema';
import { BudgetExceededError, type RunBudget } from '../../models/budget.ts';
import type { FoundPage } from '../../models/search.ts';
import { verifyFacts } from '../../nodes/verifyFacts.ts';
import { FetchError, fetchPage } from '../../sources/fetchSource.ts';
import { around, findPassage } from '../../sources/passages.ts';
import type { TeamTool } from '../loop.ts';
import { alike } from '../storyline.ts';
import { conflictText, saveFactSheet } from './facts.ts';
import { nextSourceId, saveSources } from './sources.ts';
import { wordsDir, type ContentCtx, type ContentWork } from './state.ts';

/**
 * The web research (docs/carousel-plan.md 3.1): different questions searched at the same time, everything into the one
 * fact sheet. A search model finds pages and names quotes; code opens each page itself and keeps a finding only when the
 * page says it, in the page's words. Only pages the search returned are opened, never links written inside a page.
 */

type Page = { source: Source; raw: string };
type Asked = { question: string; findings: ResearchLlm['findings']; missing: string; pages: FoundPage[]; failed?: string };

/** The address without what only counts visits: it is what the user sees and clicks. */
function cleanUrl(url: string): URL | null {
  try {
    const u = new URL(url.trim());
    for (const k of [...u.searchParams.keys()]) if (/^utm_/i.test(k)) u.searchParams.delete(k);
    u.hash = '';
    return u;
  } catch { return null; }
}
/** What makes two addresses the same page, so one page is one source. */
export function pageKey(url: string): string | null {
  const u = cleanUrl(url);
  return u && `${u.host.replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '')}${u.search}`.toLowerCase();
}

const FAILED_PAGE = 'its page could not be opened';
const NOT_THERE = 'the page does not say it';

async function ask(ctx: ContentCtx, question: string, budget: RunBudget): Promise<Asked> {
  const prompt = ctx.rt.prompts.load('research');
  try {
    // The question alone goes out: the user's notes stay here.
    const { data, pages } = await ctx.rt.models.search(
      { runId: ctx.runId, projectId: ctx.projectId, node: 'research', ...(ctx.branch ? { branch: ctx.branch } : {}), promptVersion: prompt.version, budget },
      { schema: ResearchLlmSchema, schemaName: 'research', system: ctx.rt.prompts.fill(prompt.text, { findings: String(RESEARCH_LIMITS.findings) }), user: `Today is ${new Date().toISOString().slice(0, 10)}.\n\nQuestion: ${question}` },
    );
    return { question, findings: data.findings.slice(0, RESEARCH_LIMITS.findings), missing: data.missing.trim(), pages };
  } catch (err) {
    if (err instanceof BudgetExceededError) throw err;
    console.error('[research]', err instanceof Error ? err.message : err);
    return { question, findings: [], missing: '', pages: [], failed: 'the search did not work' };
  }
}

export function researchTool(ctx: ContentCtx): TeamTool<ResearchArgs, ContentWork> {
  const { questionsPerCall, questionsPerRun, questionChars } = RESEARCH_LIMITS;
  return {
    name: 'research',
    description: `Search the web for facts you do not have. Send up to ${questionsPerCall} different questions in one call: they are searched at the same time. Every finding is checked on its page and saved as a fact with its source, ready to use; do not save it again. At most ${questionsPerRun} questions in one run, so ask only what the carousel needs and the user's material does not answer.`,
    schema: ResearchArgsSchema,
    label: (a) => (a.questions.length === 1 ? `Searching the web: ${a.questions[0]!.question}` : `Searching the web for ${a.questions.length} questions`),
    run: async ({ questions }, w, { budget }) => {
      const asked = questions.map((q) => q.question.replace(/\s+/g, ' ').trim()).filter(Boolean);
      const left = questionsPerRun - w.searched;
      if (!asked.length) return { text: 'Not searched: there is no question.' };
      if (left <= 0) return { text: `Not searched: this run had its ${questionsPerRun} questions. Work with the facts you have, and claim nothing they do not say.` };
      const most = Math.min(left, questionsPerCall);
      if (asked.length > most) return { text: `Not searched: ${asked.length} questions, and you may ask ${most} now. Send the ones the story needs most.` };
      const long = asked.find((q) => q.length > questionChars);
      if (long) return { text: `Not searched: "${long.slice(0, 60)}…" is longer than ${questionChars} characters. Ask one thing.` };
      const twin = asked.findIndex((q, i) => asked.some((x, j) => j < i && alike(x, q)));
      if (twin > 0) return { text: `Not searched: "${asked[twin]}" asks the same as another question. Each question is about something else.` };

      const found = await Promise.all(asked.map((q) => ask(ctx, q, budget)));
      // Only what the search returned counts as found: an address the model wrote itself is not opened.
      const known = new Map(found.flatMap((f) => f.pages).flatMap((p) => { const k = pageKey(p.url); return k ? [[k, { ...p, url: cleanUrl(p.url)!.href }] as const] : []; }));
      const wanted = new Set(found.flatMap((f) => {
        const own = [...new Set(f.findings.map((x) => pageKey(x.url)).filter((k): k is string => !!k && known.has(k)))];
        return own.slice(0, RESEARCH_LIMITS.pagesPerQuestion);
      }));
      const pages = new Map((await Promise.all([...wanted].map(async (key): Promise<[string, Page | null]> => {
        try { return [key, await fetchPage(known.get(key)!.url, { ...ctx.fetch, maxChars: Infinity })]; } catch (err) {
          if (!(err instanceof FetchError)) throw err;
          return [key, null];
        }
      }))));

      // One sheet: each used page becomes a source once, and its proven findings become facts.
      const sources = [...w.sources];
      const used = new Map<string, string[]>();
      const raw: FactsLlm = { facts: [], conflicts: [], sourceRoles: [] };
      const from: { question: number; claim: string }[] = [];
      const refused: { question: number; claim: string; why: string }[] = [];
      for (const [i, f] of found.entries()) {
        for (const x of f.findings) {
          const key = pageKey(x.url);
          const page = key && wanted.has(key) ? pages.get(key) : undefined;
          const refuse = (why: string) => refused.push({ question: i, claim: x.claim, why });
          if (!page || !key) { refuse(key && known.has(key) ? FAILED_PAGE : 'its address was not among the pages found'); continue; }
          const at = findPassage(page.source.paragraphs, x.quote, x.claim);
          if (!at) { refuse(NOT_THERE); continue; }
          if (raw.facts.some((y) => alike(y.claim, x.claim) && y.quote === at.quote)) continue;
          let source = sources.find((s) => s.url && pageKey(s.url) === key);
          if (!source) {
            source = { ...page.source, id: nextSourceId(sources), kind: 'web', role: x.role, paragraphs: [] };
            sources.push(source);
          }
          used.set(source.id, [...(used.get(source.id) ?? []), at.paragraphId]);
          raw.facts.push({ claim: x.claim, quote: at.quote, sourceId: source.id, paragraphId: at.paragraphId });
          from.push({ question: i, claim: x.claim });
        }
      }
      // The state keeps the passages that were used; the whole page is on disk.
      const kept = sources.map((s) => {
        const page = [...pages].find(([key]) => s.url && pageKey(s.url) === key)?.[1];
        if (s.kind !== 'web' || !page || !used.has(s.id)) return s;
        const before = s.paragraphs.map((p) => p.id);
        const { truncated: _truncated, ...rest } = s;
        return { ...rest, paragraphs: around(page.source.paragraphs, [...before.filter((id) => used.get(s.id)!.includes(id)), ...used.get(s.id)!]).concat(s.paragraphs.filter((p) => !page.source.paragraphs.some((x) => x.id === p.id))) };
      });
      const { facts, dropped, conflicts } = verifyFacts(raw, kept, w.facts);
      const added = facts.slice(w.facts.length);
      const patch = {
        sources: kept, facts, conflicts: [...w.conflicts, ...conflicts], dropped: [...w.dropped, ...dropped],
        searched: w.searched + asked.length, found: [...new Set([...w.found, ...[...known.values()].map((p) => p.url)])],
      };
      const write = (file: string, data: string) => ctx.rt.store.writeProjectFile(ctx.projectId, `${wordsDir(ctx)}/${file}`, data);
      await Promise.all([
        saveSources(ctx, kept), saveFactSheet(ctx, patch),
        write(`research-${w.searched + 1}.json`, JSON.stringify({ at: new Date().toISOString(), questions: found, refused, dropped }, null, 2)),
        ...kept.slice(w.sources.length).map((s) => write(`fetched-${s.id}.html`, pages.get(pageKey(s.url!)!)!.raw)),
      ]);

      const label = (id: string) => { const s = kept.find((x) => x.id === id)!; return [s.publisher, s.title, s.publishedAt?.slice(0, 10)].filter(Boolean).join(', '); };
      const parts = found.map((f, i) => {
        const claims = new Set(from.filter((x) => x.question === i).map((x) => x.claim.replace(/\s+/g, ' ').trim()));
        const mine = added.filter((x) => claims.has(x.claim));
        const lost = [...refused.filter((x) => x.question === i).map((x) => `"${x.claim}": ${x.why}`), ...dropped.filter((x) => claims.has(x.claim)).map((x) => `"${x.claim}": ${x.reason}`)];
        return [
          `Question ${i + 1}: ${f.question}`,
          f.failed ? `No answer: ${f.failed}.` : mine.length ? `Saved as facts:\n${mine.map((x) => `- ${x.id}: ${x.claim}${x.approved ? '' : ' (not approved: see the conflict)'}\n  quote: "${x.quote}" (${x.sourceId}: ${label(x.sourceId)})`).join('\n')}` : 'Nothing was found that its page proves.',
          ...(lost.length ? [`Not used:\n${lost.map((x) => `- ${x}`).join('\n')}`] : []),
          ...(f.missing ? [`Still open: ${f.missing}`] : []),
        ].join('\n');
      });
      const unread = [...known].filter(([k]) => !pages.get(k)).map(([, p]) => p).slice(0, 5);
      const text = [
        untrusted(parts.join('\n\n'), 'research'),
        ...(conflicts.length ? [conflictText(conflicts)] : []),
        ...(unread.length ? [`Other pages found, if you need more than this (open one with read_source):\n${unread.map((p) => `- ${p.url}${p.title ? ` (${p.title})` : ''}`).join('\n')}`] : []),
        `${added.length} new fact${added.length === 1 ? '' : 's'} on the sheet. ${questionsPerRun - patch.searched} question${questionsPerRun - patch.searched === 1 ? '' : 's'} left in this run.`,
      ].join('\n\n');
      return { text, patch, metadata: { questions: asked.length, facts: added.length, refused: refused.length + dropped.length } };
    },
  };
}
