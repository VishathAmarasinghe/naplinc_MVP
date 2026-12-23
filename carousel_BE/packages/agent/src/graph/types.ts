import type { Brief, CheckReport, Concept, CostEntry, Design, DesignDraft, DesignFinding, DesignReviewScores, Fact, LibraryPick, LostItem, RunError, Source } from '@vb/schema';
import type { RunBudget } from '../models/budget.ts';
import type { EventSink } from '../tools/types.ts';
import type { RunInput } from '../nodes/ingest.ts';

export type FactConflict = { factIds: string[]; note: string; preferredFactId: string };
export type DroppedFact = { claim: string; reason: string };

/**
 * What the user is shown for a concept (SYSTEM-CHANGES §6): ready on the first draft, ready after fix rounds, ready as
 * the smart-block fallback, or needs_fix when even the fallback did not pass. `failed` has no design at all.
 */
export type BranchStatus = 'running' | 'ready' | 'ready_after_fix' | 'fallback' | 'needs_fix' | 'failed';
/** Statuses with a design the user can pick. */
export const SHOWN_STATUSES: readonly BranchStatus[] = ['ready', 'ready_after_fix', 'fallback', 'needs_fix'];

/** The last visual review of a branch: scores and findings, or null when the review could not run. */
export type BranchReview = { passed: boolean; scores: DesignReviewScores; findings: DesignFinding[]; summary: string };

/** One converted and checked round, kept so the best round can be shown when the loop stops early. */
export type BranchSnapshot = {
  round: number; draft: DesignDraft; design: Design; lost: LostItem[]; overLimit?: boolean; roundTrip: { pageId: string; percent: number }[]; report: CheckReport;
  /** The round's visual review result; undefined when it was not reviewed (the cost cap stopped the loop first). */
  reviewPassed?: boolean;
  /** Sum of that review's scores: decides between rounds with as many measured errors. */
  reviewScore?: number;
};

/**
 * The generated picture of a concept whose material is an image (vb4 P3.3): the stored asset, or why there is none (the
 * design then uses type, icons or a diagram).
 */
export type BranchPicture =
  | { assetId: string; alt: string; width: number; height: number; reason?: undefined }
  | { assetId?: undefined; reason: string };

export type BranchState = {
  conceptId: string; concept: Concept; draft?: DesignDraft; design?: Design; lost: LostItem[]; reports: CheckReport[];
  /** Fix rounds done (0 … MAX_FIX_ROUNDS). */
  rounds: number; status: BranchStatus; reason?: string; roundTrip: { pageId: string; percent: number }[];
  /** Set by convert: the sanitiser found more than 400 elements or 60 KB on a page. */
  overLimit?: boolean;
  /** The last visual review (generation), if one ran. */
  review?: BranchReview | null;
  /** Set once the smart-block fallback has been drawn. */
  fellBack?: boolean;
  /** The round with the fewest measured errors so far. */
  best?: BranchSnapshot;
  /** The best round before the current one, until the current one is reviewed: it wins a tie on errors with better scores. */
  earlierBest?: BranchSnapshot;
  /** Rounds stored under concepts/<id>/rounds/ (0 = first draft). */
  attempt?: number;
  /** Set before the design call when the concept's material is an image. */
  picture?: BranchPicture;
  /** The self-critique of the first draft (vb4 P2.6). */
  revise?: BranchRevise;
};

/**
 * The designer's look at its own render (vb4 P2.6): pending after the design step, checking while a revised page is
 * converted and measured, done after. `kept` is true when the revised page replaced the original (no more errors).
 */
export type BranchRevise = {
  state: 'pending' | 'checking' | 'done';
  verdict?: 'keep' | 'revise' | 'failed';
  critique?: string[];
  kept?: boolean;
  errorsBefore?: number;
  errorsAfter?: number;
  reason?: string;
};

export type GraphState = {
  runId: string; projectId: string; mode: 'interactive' | 'batch'; input: RunInput; scenarioAnswer?: string | null; references: 'on' | 'off';
  sources: Source[]; brief?: Brief; answer?: string | null; facts: Fact[]; conflicts: FactConflict[]; dropped: DroppedFact[];
  library?: LibraryPick; concepts: Concept[]; excludeIdeas: string[]; branches: Record<string, BranchState>;
  chosenConceptId?: string; costs: CostEntry[]; errors: RunError[];
  /** Batch mode: every concept with a design (ready, after fix, fallback or needs_fix), kept for scoring (finalize saves the first). */
  chosenConceptIds?: string[];
  /** The last answer at pick_concept, for routing. */
  pickAction?: 'pick' | 'more';
  /** Set by ingest when a link could not be read: the run ends with status needs_text. */
  halt?: 'needs_text';
};

/** What a node gets besides the state: the run's budget and event sink (not part of the checkpointed state). */
export type NodeCtx = { budget?: RunBudget; sink?: EventSink };
