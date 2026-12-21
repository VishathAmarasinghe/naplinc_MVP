import type { Brief, BriefLlm, Concept, ConceptsLlm, DesignLlm, Fact } from '@vb/schema';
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

/** A graph state for node tests: an idea, single post, nothing produced yet. */
export function baseState(projectId: string, over: Partial<GraphState> = {}): GraphState {
  return {
    runId: 'r1', projectId, mode: 'interactive', input: { kind: 'idea', text: "Don't reuse passwords", format: 'single' }, references: 'on',
    sources: [{ id: 's1', kind: 'idea', role: 'unknown', paragraphs: [{ id: 'p1', text: "Don't reuse passwords" }] }],
    facts: [], conflicts: [], dropped: [], concepts: [], excludeIdeas: [], branches: {}, costs: [], errors: [], ...over,
  };
}

export const briefLlm = (over: Partial<BriefLlm> = {}): BriefLlm => ({
  platform: 'LinkedIn', audience: 'Office workers', contentShape: 'opinion', items: null,
  coreMessage: 'One leaked password unlocks every account you reuse it on.', angle: 'skeleton key', hookOptions: sampleHooks(),
  tone: 'direct', format: 'single', pages: null, mustInclude: [], strategyHints: ['metaphor'], missing: null, topicTags: ['Security', 'passwords'],
  ...over,
});

type Row = [ConceptsLlm['concepts'][number]['strategy'], string, string];
type Family = ConceptsLlm['concepts'][number]['direction']['family'];
/** Three families per set; each set brings new ones ("three more" needs at least two). */
const FAMILY: Record<'first' | 'more' | 'third', Family[]> = {
  first: ['type-poster', 'hero-number', 'split'], more: ['timeline-path', 'diagram', 'split'], third: ['annotated-object', 'editorial', 'stacked-rows'],
};
const THEME = ['night', 'light', 'night'];

/** An art direction (vb4 P2.1) for test concepts. */
export const sampleDirection = (over: Partial<ConceptsLlm['concepts'][number]['direction']> = {}): ConceptsLlm['concepts'][number]['direction'] => ({
  family: 'type-poster', theme: 'night', type: 'one statement at hero size, nothing else bold', wireframe: '  ONE KEY\n  OPENS EVERY\n  DOOR\n\n  [key icon]',
  boldMove: 'the statement fills the page', material: 'type', imageBrief: null, avoid: 'no cards, no accent word', ...over,
});

const IDEAS: Record<'first' | 'more' | 'third', Row[]> = {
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
  third: [
    ['story', 'How many doors does your key open', 'A ring of keys where every key is the same shape'],
    ['data', 'Six in ten reuse a work login', 'A ten-person row with six figures highlighted'],
    ['example', 'A gym app leak reaches your bank', 'A dumbbell chained to a bank card'],
  ],
};

/** Three distinct concepts; 'carousel' adds page plans of `pages` entries starting with the cover. */
export function conceptsLlm(variant: 'first' | 'more' | 'third' | 'carousel' = 'first', pages = 6): ConceptsLlm {
  return {
    picture: { needed: false, reason: 'Type carries it' },
    concepts: IDEAS[variant === 'carousel' ? 'first' : variant].map(([strategy, idea, visual], i) => ({
      strategy, idea, headline: idea,
      direction: sampleDirection({ family: FAMILY[variant === 'carousel' ? 'first' : variant][i]!, theme: THEME[i]!, boldMove: visual }), approach: 'free', block: null, borrows: [], newIdea: 'Doors drawn as simple outlines',
      pages: variant === 'carousel'
        ? Array.from({ length: pages }, (_, i) => ({ role: i === 0 ? 'cover' as const : i === pages - 1 ? 'closing' as const : 'content' as const, message: `Page ${i + 1} of ${idea}` }))
        : null,
    })),
  };
}


export const sampleFacts = (): Fact[] => [
  { id: 'f1', claim: '62% reuse passwords', quote: '62% reuse the same password', sourceId: 's1', paragraphId: 'p1', numbers: [{ raw: '62%', value: 62, unit: '%' }], approved: true },
  { id: 'f2', claim: '70% reuse passwords', quote: '70% reuse passwords', sourceId: 's2', paragraphId: 'p1', numbers: [{ raw: '70%', value: 70, unit: '%' }], approved: false, conflictsWith: ['f1'] },
];

export const sampleConcept = (over: Partial<Concept> = {}): Concept => ({
  id: 'c1', strategy: 'metaphor', idea: 'One key opens every door you own', headline: 'One key opens every door',
  direction: sampleDirection({ boldMove: 'A brass key and a row of doors' }), approach: 'free',
  borrows: [], newIdea: 'outline doors', ...over,
});

export const branchOf = (concept: Concept): BranchState => ({ conceptId: concept.id, concept, lost: [], reports: [], rounds: 0, status: 'running', roundTrip: [] });

export const PAGE_HTML = '<div data-name="Page" style="position:relative;width:1080px;height:1350px;padding:64px 64px 144px"><h1 data-name="Headline" data-fact="f1" style="font-size:96px">62% reuse <span data-mark="accent">one key</span></h1></div>';

export const designLlm = (over: Partial<DesignLlm> = {}): DesignLlm => ({
  pages: [{
    role: 'cover', layoutPlan: 'Header y 64–400: headline 96px, 2 lines. Body y 456–1206.', html: PAGE_HTML, blockJson: null,
    background: [{ type: 'gradient', color: null, angle: 160, from: 'var(--bg)', to: '$bg-dark', gap: null, opacity: null, asset: null, focus: null }], footerNote: null,
  }],
  usedFactIds: ['f1', 'f2', 'f9'],
  ...over,
});
