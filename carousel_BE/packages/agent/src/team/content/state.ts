import type { Fact, RunEvent, Source, Storyline } from '@vb/schema';
import type { DroppedFact, FactConflict } from '../../graph/types.ts';
import type { FetchOptions } from '../../sources/fetchSource.ts';
import type { RunInput } from '../../nodes/ingest.ts';
import type { Verdict } from '../../nodes/claimCheck.ts';
import type { Runtime } from '../../runtime.ts';

/** What the content agent works on during a turn; saved with its conversation after every step. */
export type ContentWork = {
  sources: Source[]; facts: Fact[]; conflicts: FactConflict[]; dropped: DroppedFact[];
  /** The saved storyline: every check passed. */
  storyline: Storyline | null;
  /** Questions the research has searched so far, and the pages it found: read_source may open those. */
  searched: number;
  found: string[];
  /** The refused storyline with the fewest problems, shown to the user when the steps run out before a save. */
  attempt: { storyline: Storyline; problems: string[] } | null;
  /** Texts of the saved words the claim check gave no answer for. */
  unchecked: string[];
  /** The claim check's verdicts so far: words that did not change are not asked about again. */
  judged: Record<string, Verdict>;
  questions: number;
  /** A thin message was sent back already. */
  sentBack: boolean;
  /** What it wrote to the designer in this turn. */
  message: string | null;
  /** A question for the user noted during a draft: asked only if the user picks that draft. */
  pendingQuestion: { question: string; reason: string } | null;
};

/** What the content agent keeps from turn to turn: everything of its work but what belongs to one turn. */
export type ContentData = Pick<ContentWork, 'sources' | 'facts' | 'conflicts' | 'dropped' | 'storyline' | 'searched' | 'found' | 'judged' | 'questions' | 'pendingQuestion'>;

/**
 * `words`: from the input to the approved words. `draft`: answering the designer while three drafts are made at once, when
 * the user is asked nothing. `polish`: answering the designer after the pick.
 */
export type ContentStage = 'words' | 'draft' | 'polish';

export type ContentCtx = {
  rt: Runtime; projectId: string; runId: string; input: RunInput; mode: 'interactive' | 'batch'; scenarioAnswer?: string | null;
  emit(e: RunEvent): void; fetch?: FetchOptions;
  stage: ContentStage;
  /** Questions the user may have been asked in all, this one included. */
  askLimit: number;
  /** The draft it works on; its words are saved in their own folder, so drafts never overwrite each other. */
  branch?: string;
};

/** Where the words, facts and sources are saved: the run's for the approved words, a draft's own after that. */
export const wordsDir = (ctx: Pick<ContentCtx, 'branch'>) => (ctx.branch ? `concepts/${ctx.branch}/words` : 'source');

