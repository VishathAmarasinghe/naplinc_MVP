import { SaveFactsArgsSchema, type SaveFactsArgs } from '@vb/schema';
import type { FactConflict } from '../../graph/types.ts';
import { settleConflicts, verifyFacts } from '../../nodes/verifyFacts.ts';
import { findPassage } from '../../sources/passages.ts';
import type { TeamTool } from '../loop.ts';
import { saveSources } from './sources.ts';
import { wordsDir, type ContentCtx, type ContentWork } from './state.ts';

/** What to do about a refused fact, by verifyFacts' reason. */
const ADVICE: Record<string, string> = {
  'quote not found in the source': 'copy one unbroken piece of one paragraph, without "...", and check sourceId and paragraphId',
  'number not in the quote': 'the quote must hold every number of the claim. When they stand in different places, save two facts',
  'claim too long': 'at most 200 characters',
  'quote too long': 'at most 300 characters: quote only the few words that prove the claim. When they stand in different places, save two facts',
  'empty claim': 'say what the quote proves',
};

/** facts.json of the run or the draft: the one sheet every slide is written from. */
export const saveFactSheet = (ctx: Pick<ContentCtx, 'rt' | 'projectId' | 'branch'>, w: Pick<ContentWork, 'facts' | 'dropped' | 'conflicts'>) =>
  ctx.rt.store.writeProjectFile(ctx.projectId, `${wordsDir(ctx)}/facts.json`, JSON.stringify({ facts: w.facts, dropped: w.dropped, conflicts: w.conflicts }, null, 2));

export const conflictText = (conflicts: FactConflict[]): string =>
  `Conflicts:\n${conflicts.map((c) => `- ${c.factIds.join(' and ')}: ${c.note}. Code chose ${c.preferredFactId}.`).join('\n')}\nTo use another one, or all because they are about different things, decide it in \`settle\` of save_facts, with the reason.`;

/** A quote that is almost right (a word changed, pieces joined with "...") is replaced by the source's own words where they prove the claim. */
function mended(f: SaveFactsArgs['facts'][number], sources: ContentWork['sources']): SaveFactsArgs['facts'][number] {
  const paragraphs = sources.find((s) => s.id === f.sourceId)?.paragraphs ?? [];
  for (const piece of [f.quote, ...f.quote.split(/\s*(?:\.{3}|…)\s*/).filter((x) => x.length >= 20 && x !== f.quote)]) {
    const at = findPassage(paragraphs, piece, f.claim);
    if (at) return { ...f, ...at };
  }
  return f;
}

export function saveFactsTool(ctx: ContentCtx): TeamTool<SaveFactsArgs, ContentWork> {
  return {
    name: 'save_facts',
    description: 'Save the facts the carousel may state from the user\'s words, links and files, each with the exact quote that proves it. Save the ones you will use in one call; call it again only to correct refused facts, to add new ones or to settle a conflict. Send only facts that are not saved yet: what `research` found is saved already. `conflicts` and its indexes are about the facts of this call (0-based). `settle` decides between saved facts that were reported as disagreeing. `sourceRoles`: "original" for a source that reports its own research, data or experience, "secondary" when it reports what others found, else "unknown".',
    schema: SaveFactsArgsSchema,
    label: () => 'Checking the facts',
    run: async ({ settle, ...args }, w) => {
      const settled = settleConflicts(w.facts, w.conflicts, w.sources, settle);
      const { facts, dropped, conflicts } = verifyFacts({ ...args, facts: args.facts.map((f) => mended(f, w.sources)) }, w.sources, settled.facts);
      const roles = new Map(args.sourceRoles.map((r) => [r.sourceId, r.role]));
      // What the user typed as an answer or a comment is theirs, whatever the model calls it.
      const sources = w.sources.map((s) => (roles.has(s.id) && s.role === 'unknown' ? { ...s, role: roles.get(s.id)! } : s));
      const known = new Set(w.facts.map((f) => f.id));
      const added = facts.filter((f) => !known.has(f.id));
      const patch = {
        sources, facts, conflicts: [...settled.conflicts, ...conflicts],
        // A fact that was refused and then saved is no longer a refused one.
        dropped: [...w.dropped, ...dropped].filter((d) => !facts.some((f) => f.claim === d.claim)),
      };
      await saveSources(ctx, sources);
      await saveFactSheet(ctx, patch);
      const decided = settle.length - settled.refused.length;
      const text = [
        added.length ? `Saved:\n${added.map((f) => `- ${f.id}: ${f.claim}${f.approved ? '' : ' (not approved: see the conflict)'}`).join('\n')}` : decided ? '' : 'Nothing new was saved.',
        ...(decided ? [`Settled. Facts you may use now: ${facts.filter((f) => f.approved).map((f) => f.id).join(', ')}.`] : []),
        ...(settled.refused.length ? [`Not settled:\n${settled.refused.map((x) => `- ${x}`).join('\n')}`] : []),
        ...(conflicts.length ? [conflictText(conflicts)] : []),
        ...(dropped.length ? [`Refused:\n${dropped.map((d) => `- "${d.claim}": ${d.reason}. To fix it: ${ADVICE[d.reason] ?? 'check the quote'}.`).join('\n')}\nCorrect the ones you need and save them again. Leave out what the sources do not say.`] : []),
      ].filter(Boolean).join('\n\n');
      return { text, patch };
    },
  };
}
