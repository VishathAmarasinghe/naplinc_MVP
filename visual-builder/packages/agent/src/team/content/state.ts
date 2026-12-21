import type { CopySheet, Fact, RunEvent, Source } from '@vb/schema';
import type { DroppedFact, FactConflict } from '../../graph/types.ts';
import type { FetchOptions } from '../../sources/fetchSource.ts';
import type { RunInput } from '../../nodes/ingest.ts';
import type { Verdict } from '../../nodes/claimCheck.ts';
import type { Runtime } from '../../runtime.ts';

/** What the content agent works on during a turn; saved with its conversation after every step. */
export type ContentWork = {
  sources: Source[]; facts: Fact[]; conflicts: FactConflict[]; dropped: DroppedFact[];
  /** The saved words: every check passed. */
  copy: CopySheet | null;
  /** The refused words with the fewest problems, shown to the user when the steps run out before a save. */
  attempt: { copy: CopySheet; problems: string[] } | null;
  /** Texts of the saved words the claim check gave no answer for. */
  unchecked: string[];
  /** The claim check's verdicts so far: words that did not change are not asked about again. */
  judged: Record<string, Verdict>;
  questions: number;
  /** A thin message was sent back already. */
  sentBack: boolean;
  /** What it wrote to the designer in this turn. */
  message: string | null;
};

export type ContentCtx = {
  rt: Runtime; projectId: string; runId: string; input: RunInput; mode: 'interactive' | 'batch'; scenarioAnswer?: string | null;
  emit(e: RunEvent): void; fetch?: FetchOptions;
};

