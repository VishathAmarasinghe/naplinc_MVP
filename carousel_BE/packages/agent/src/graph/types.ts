import type { Brief, CheckReport, Concept, CostEntry, Design, DesignDraft, Fact, LostItem, RunError, Source } from '@vb/schema';
import type { RunBudget } from '../models/budget.ts';
import type { EventSink } from '../tools/types.ts';
import type { RunInput } from '../nodes/ingest.ts';

export type FactConflict = { factIds: string[]; note: string; preferredFactId: string };
export type DroppedFact = { claim: string; reason: string };

/** What the user is shown for a concept: ready, or needs_fix when problems are left. `failed` has no design at all. */
export type BranchStatus = 'running' | 'ready' | 'needs_fix' | 'failed';
/** Statuses with a design the user can pick. */
export const SHOWN_STATUSES: readonly BranchStatus[] = ['ready', 'needs_fix'];

/**
 * The generated picture of a concept whose material is an image (vb4 P3.3): the stored asset, or why there is none (the
 * design then uses type, icons or a diagram).
 */
export type BranchPicture =
  | { assetId: string; alt: string; width: number; height: number; reason?: undefined }
  | { assetId?: undefined; reason: string };

export type BranchState = {
  conceptId: string; concept: Concept; draft?: DesignDraft; design?: Design; lost: LostItem[]; reports: CheckReport[];
  status: BranchStatus; reason?: string; roundTrip: { pageId: string; percent: number }[];
  /** Set by convert: the sanitiser found more than 400 elements or 60 KB on a page. */
  overLimit?: boolean;
  /** Set before the design call when the concept's material is an image. */
  picture?: BranchPicture;
};

export type GraphState = {
  runId: string; projectId: string; mode: 'interactive' | 'batch'; input: RunInput; scenarioAnswer?: string | null;
  sources: Source[]; brief?: Brief; answer?: string | null; facts: Fact[]; conflicts: FactConflict[]; dropped: DroppedFact[];
  concepts: Concept[]; excludeIdeas: string[]; branches: Record<string, BranchState>;
  chosenConceptId?: string; coverOf?: string; costs: CostEntry[]; errors: RunError[];
  /** Batch mode: every concept with a design (ready or needs_fix), kept for scoring (finalize saves the first). */
  chosenConceptIds?: string[];
  /** The last answer at pick_concept, for routing. */
  pickAction?: 'pick' | 'more';
  /** Set by ingest when a link could not be read: the run ends with status needs_text. */
  halt?: 'needs_text';
};

/** What a node gets besides the state: the run's budget and event sink (not part of the checkpointed state). */
export type NodeCtx = { budget?: RunBudget; sink?: EventSink };
