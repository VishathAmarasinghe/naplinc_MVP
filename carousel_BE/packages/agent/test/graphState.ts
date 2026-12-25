import type { Brief, Concept, DesignLlm, Fact } from '@vb/schema';
import type { BranchState, GraphState } from '../src/graph/types.ts';

export const sampleHooks = (): Brief['hookOptions'] => [
  { text: 'One key, every door', basis: 'reuse' },
  { text: 'Your gym login opens payroll', basis: 'work and home accounts' },
  { text: 'Stop handing out spare keys', basis: 'the advice' },
];

export const sampleBrief = (over: Partial<Brief> = {}): Brief => ({
  platform: 'linkedin', audience: 'Office workers', contentShape: 'opinion', items: null,
  coreMessage: 'One leaked password unlocks every account you reuse it on.', angle: 'skeleton key', hookOptions: sampleHooks(),
  tone: 'direct', format: 'single', mustInclude: [], strategyHints: [], topicTags: ['security'], ...over,
});

/** A graph state for node tests: an idea, nothing produced yet. */
export function baseState(projectId: string, over: Partial<GraphState> = {}): GraphState {
  return {
    runId: 'r1', projectId, mode: 'interactive', input: { kind: 'idea', text: "Don't reuse passwords" },
    sources: [{ id: 's1', kind: 'idea', role: 'unknown', paragraphs: [{ id: 'p1', text: "Don't reuse passwords" }] }],
    facts: [], conflicts: [], dropped: [], concepts: [], excludeIdeas: [], branches: {}, costs: [], errors: [], ...over,
  };
}

/** An art direction (vb4 P2.1) for test concepts. */
export const sampleDirection = (over: Partial<NonNullable<Concept['direction']>> = {}): NonNullable<Concept['direction']> => ({
  family: 'type-poster', theme: 'night', type: 'one statement at hero size, nothing else bold', wireframe: '  ONE KEY\n  OPENS EVERY\n  DOOR\n\n  [key icon]',
  boldMove: 'the statement fills the page', material: 'type', imageBrief: null, avoid: 'no cards, no accent word', ...over,
});

export const sampleFacts = (): Fact[] => [
  { id: 'f1', claim: '62% reuse passwords', quote: '62% reuse the same password', sourceId: 's1', paragraphId: 'p1', numbers: [{ raw: '62%', value: 62, unit: '%' }], approved: true },
  { id: 'f2', claim: '70% reuse passwords', quote: '70% reuse passwords', sourceId: 's2', paragraphId: 'p1', numbers: [{ raw: '70%', value: 70, unit: '%' }], approved: false, conflictsWith: ['f1'] },
];

export const sampleConcept = (over: Partial<Concept> = {}): Concept => ({
  id: 'c1', strategy: 'metaphor', idea: 'One key opens every door you own', headline: 'One key opens every door',
  direction: sampleDirection({ boldMove: 'A brass key and a row of doors' }), approach: 'free',
  borrows: [], newIdea: 'outline doors', ...over,
});

export const branchOf = (concept: Concept): BranchState => ({ conceptId: concept.id, concept, lost: [], reports: [], status: 'running', roundTrip: [] });

export const PAGE_HTML = '<div data-name="Page" style="position:relative;width:1080px;height:1350px;padding:64px 64px 144px"><h1 data-name="Headline" data-fact="f1" style="font-size:96px">62% reuse <span data-mark="accent">one key</span></h1></div>';

export const designLlm = (over: Partial<DesignLlm> = {}): DesignLlm => ({
  pages: [{
    role: 'cover', layoutPlan: 'Header y 64–400: headline 96px, 2 lines. Body y 456–1206.', html: PAGE_HTML,
    background: [{ type: 'gradient', color: null, angle: 160, from: 'var(--bg)', to: '$bg-dark', gap: null, opacity: null, asset: null, focus: null, name: null, scale: null, fade: null }], footerNote: null,
  }],
  usedFactIds: ['f1', 'f2', 'f9'],
  ...over,
});
