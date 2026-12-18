import type { Brief, BriefLlm } from '@vb/schema';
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
