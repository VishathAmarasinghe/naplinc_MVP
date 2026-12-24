import { Annotation } from '@langchain/langgraph';
import type { Brief, Concept, CostEntry, Fact, RunError, Source } from '@vb/schema';
import type { RunInput } from '../nodes/ingest.ts';
import type { BranchState, DroppedFact, FactConflict, GraphState } from './types.ts';

const last = <T>() => Annotation<T>();
const listOf = <T>() => Annotation<T[]>({ reducer: (_a, b) => b, default: () => [] });

/**
 * The checkpointed graph state. Every key keeps the last value written, except `branches` (merged by concept id) and
 * `costs` and `errors` (appended).
 */
export const GraphAnnotation = Annotation.Root({
  runId: last<string>(),
  projectId: last<string>(),
  mode: last<GraphState['mode']>(),
  input: last<RunInput>(),
  scenarioAnswer: last<string | null | undefined>(),
  sources: listOf<Source>(),
  brief: last<Brief | undefined>(),
  answer: last<string | null | undefined>(),
  facts: listOf<Fact>(),
  conflicts: listOf<FactConflict>(),
  dropped: listOf<DroppedFact>(),
  concepts: listOf<Concept>(),
  excludeIdeas: listOf<string>(),
  branches: Annotation<Record<string, BranchState>>({ reducer: (a, b) => ({ ...a, ...b }), default: () => ({}) }),
  chosenConceptId: last<string | undefined>(),
  /** The look whose cover the user wants on the slides of the chosen one. */
  coverOf: last<string | undefined>(),
  chosenConceptIds: last<string[] | undefined>(),
  pickAction: last<'pick' | 'more' | undefined>(),
  halt: last<'needs_text' | undefined>(),
  costs: Annotation<CostEntry[]>({ reducer: (a, b) => a.concat(b), default: () => [] }),
  errors: Annotation<RunError[]>({ reducer: (a, b) => a.concat(b), default: () => [] }),
});

export type GraphUpdate = Partial<GraphState>;
