import { FactsLlmSchema, type FactsLlm } from '@vb/schema';
import { verifyFacts } from '../../nodes/verifyFacts.ts';
import type { TeamTool } from '../loop.ts';
import { saveSources } from './sources.ts';
import { wordsDir, type ContentCtx, type ContentWork } from './state.ts';

/** What to do about a refused fact, by verifyFacts' reason. */
const ADVICE: Record<string, string> = {
  'quote not found in the source': 'copy the quote character for character from one paragraph, and check sourceId and paragraphId',
  'number not in the quote': 'the quote must hold the same number as the claim: choose another quote or correct the claim',
  'claim too long': 'at most 200 characters',
  'quote too long': 'at most 300 characters: quote only the part that proves the claim',
  'empty claim': 'say what the quote proves',
};

export function saveFactsTool(ctx: ContentCtx): TeamTool<FactsLlm, ContentWork> {
  return {
    name: 'save_facts',
    description: 'Save the facts the post may state, each with the exact quote that proves it. Save the ones you will use, at most 12, in one call; call it again only to correct refused facts or to add new ones. Send only facts that are not saved yet. `conflicts` and its indexes are about the facts of this call (0-based). `sourceRoles`: "original" for a source that reports its own research, data or experience, "secondary" when it reports what others found, else "unknown".',
    schema: FactsLlmSchema,
    label: () => 'Checking the facts',
    run: async (args, w) => {
      const { facts, dropped, conflicts } = verifyFacts(args, w.sources, w.facts);
      const roles = new Map(args.sourceRoles.map((r) => [r.sourceId, r.role]));
      // What the user typed as an answer or a comment is theirs, whatever the model calls it.
      const sources = w.sources.map((s) => (roles.has(s.id) && s.role === 'unknown' ? { ...s, role: roles.get(s.id)! } : s));
      const known = new Set(w.facts.map((f) => f.id));
      const added = facts.filter((f) => !known.has(f.id));
      const patch = {
        sources, facts, conflicts: [...w.conflicts, ...conflicts],
        // A fact that was refused and then saved is no longer a refused one.
        dropped: [...w.dropped, ...dropped].filter((d) => !facts.some((f) => f.claim === d.claim)),
      };
      await saveSources(ctx, sources);
      await ctx.rt.store.writeProjectFile(ctx.projectId, `${wordsDir(ctx)}/facts.json`, JSON.stringify({ facts, dropped: patch.dropped, conflicts: patch.conflicts }, null, 2));
      const text = [
        added.length ? `Saved:\n${added.map((f) => `- ${f.id}: ${f.claim}${f.approved ? '' : ' (not approved: see the conflict)'}`).join('\n')}` : 'Nothing new was saved.',
        ...(conflicts.length ? [`Conflicts:\n${conflicts.map((c) => `- ${c.factIds.join(' and ')}: ${c.note}. Use ${c.preferredFactId}.`).join('\n')}`] : []),
        ...(dropped.length ? [`Refused:\n${dropped.map((d) => `- "${d.claim}": ${d.reason}. To fix it: ${ADVICE[d.reason] ?? 'check the quote'}.`).join('\n')}\nCorrect the ones you need and save them again. Leave out what the sources do not say.`] : []),
      ].join('\n\n');
      return { text, patch };
    },
  };
}
