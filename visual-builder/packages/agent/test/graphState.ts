import type { Brief, BriefLlm, ConceptsLlm } from '@vb/schema';
import type { GraphState } from '../src/graph/types.ts';

export const sampleBrief = (over: Partial<Brief> = {}): Brief => ({
  audience: 'Office workers', coreMessage: 'One leaked password unlocks every account you reuse it on.', angle: 'skeleton key',
  tone: 'direct', format: 'single', mustInclude: [], strategyHints: [], topicTags: ['security'], ...over,
});

/** A graph state for node tests: an idea, single post, nothing produced yet. */
export function baseState(projectId: string, over: Partial<GraphState> = {}): GraphState {
  return {
    runId: 'r1', projectId, mode: 'interactive', input: { kind: 'idea', text: "Don't reuse passwords", format: 'single' }, references: 'on',
    sources: [{ id: 's1', kind: 'idea', role: 'unknown', paragraphs: [{ id: 'p1', text: "Don't reuse passwords" }] }],
    facts: [], conflicts: [], dropped: [], concepts: [], excludeIdeas: [], branches: {}, costs: [], errors: [], ...over,
  };
}

export const briefLlm = (over: Partial<BriefLlm> = {}): BriefLlm => ({
  audience: 'Office workers', coreMessage: 'One leaked password unlocks every account you reuse it on.', angle: 'skeleton key',
  tone: 'direct', format: 'single', pages: null, mustInclude: [], strategyHints: ['metaphor'], missing: null, topicTags: ['Security', 'passwords'],
  ...over,
});

const IDEAS: Record<'first' | 'more', [ConceptsLlm['concepts'][number]['strategy'], string, string][]> = {
  first: [
    ['metaphor', 'One key opens every door you own', 'A single brass key in a lock, a row of doors swinging open behind it'],
    ['data', 'Sixty two percent reuse logins at work', 'A giant number beside a short label and a source line'],
    ['contrast', 'Unique logins versus shared ones', 'Two columns: tidy separate vaults on the left, a tangled cable on the right'],
  ],
  more: [
    ['story', 'Monday morning after a shopping breach', 'A comic strip of three panels ending on a locked laptop'],
    ['example', 'Your streaming login opens payroll', 'A remote control whose button is labelled payroll'],
    ['metaphor', 'Dominoes falling from one leak', 'A line of dominoes, the first labelled shop, the last labelled bank'],
  ],
};

/** Three distinct concepts; 'carousel' adds page plans of `pages` entries starting with the cover. */
export function conceptsLlm(variant: 'first' | 'more' | 'carousel' = 'first', pages = 6): ConceptsLlm {
  return {
    concepts: IDEAS[variant === 'more' ? 'more' : 'first'].map(([strategy, idea, visual]) => ({
      strategy, idea, visual, approach: 'free', block: null, borrows: [], newIdea: 'Doors drawn as simple outlines',
      pages: variant === 'carousel'
        ? Array.from({ length: pages }, (_, i) => ({ role: i === 0 ? 'cover' as const : i === pages - 1 ? 'closing' as const : 'content' as const, message: `Page ${i + 1} of ${idea}` }))
        : null,
    })),
  };
}
