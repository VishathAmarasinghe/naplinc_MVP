import type { Brief, CheckReport, Concept, CostEntry, Design, DesignDraft, Fact, LibraryPick, LostItem, RunError, Source } from '@vb/schema';
import type { RunBudget } from '../models/budget.ts';
import type { EventSink } from '../tools/types.ts';
import type { RunInput } from '../nodes/ingest.ts';

export type FactConflict = { factIds: string[]; note: string; preferredFactId: string };
export type DroppedFact = { claim: string; reason: string };

export type BranchStatus = 'running' | 'passed' | 'needs_fix' | 'fallback' | 'failed';
export type BranchState = {
  conceptId: string; concept: Concept; draft?: DesignDraft; design?: Design; lost: LostItem[]; reports: CheckReport[];
  rounds: number; status: BranchStatus; reason?: string; roundTrip: { pageId: string; percent: number }[];
  /** Set by convert: the sanitiser found more than 400 elements or 60 KB on a page. */
  overLimit?: boolean;
};

export type GraphState = {
  runId: string; projectId: string; mode: 'interactive' | 'batch'; input: RunInput; scenarioAnswer?: string | null; references: 'on' | 'off';
  sources: Source[]; brief?: Brief; answer?: string | null; facts: Fact[]; conflicts: FactConflict[]; dropped: DroppedFact[];
  library?: LibraryPick; concepts: Concept[]; excludeIdeas: string[]; branches: Record<string, BranchState>;
  chosenConceptId?: string; costs: CostEntry[]; errors: RunError[];
  /** Batch mode: every passed or needs_fix concept, kept for scoring (finalize saves the first). */
  chosenConceptIds?: string[];
  /** The last answer at pick_concept, for routing. */
  pickAction?: 'pick' | 'more';
  /** Set by ingest when a link could not be read: the run ends with status needs_text. */
  halt?: 'needs_text';
};

/** What a node gets besides the state: the run's budget and event sink (not part of the checkpointed state). */
export type NodeCtx = { budget?: RunBudget; sink?: EventSink };
