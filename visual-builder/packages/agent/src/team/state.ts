import { Annotation } from '@langchain/langgraph';
import type { CopyChange, CopySheet, TeamMessage } from '@vb/schema';
import type { DraftRecord } from './design/state.ts';
import type { Verdict } from '../nodes/claimCheck.ts';
import { GraphAnnotation } from '../graph/state.ts';
import type { GraphState } from '../graph/types.ts';
import type { TalkMessage } from './history.ts';

const last = <T>() => Annotation<T>();
const listOf = <T>() => Annotation<T[]>({ reducer: (_a, b) => b, default: () => [] });

/**
 * The saved state of a two-agent run: today's keys, so the picker, the reports and the score sheet keep working, and the
 * agents' own (docs/two-agent-plan.md B4). Plain data only, and pictures as file paths.
 */
export const TeamAnnotation = Annotation.Root({
  ...GraphAnnotation.spec,
  /** Tells a team run from a classic one when only its id is known. */
  engine: last<'team'>(),
  copy: last<CopySheet | undefined>(),
  /** What is still wrong with the words, when the agent's steps ran out before a clean save. */
  copyOpen: listOf<string>(),
  /** What the last turn changed in the words. */
  copyChanges: listOf<CopyChange>(),
  copyAction: last<'approve' | 'change' | undefined>(),
  judged: last<Record<string, Verdict> | undefined>(),
  questions: last<number | undefined>(),
  contentTalk: listOf<TalkMessage>(),
  designTalk: listOf<TalkMessage>(),
  messages: listOf<TeamMessage>(),
  /** How each draft went, by concept id: its versions and why it stopped. The page itself is in `branches`. */
  drafts: Annotation<Record<string, DraftRecord>>({ reducer: (a, b) => ({ ...a, ...b }), default: () => ({}) }),
});

export type TeamState = GraphState & {
  engine: 'team'; copy?: CopySheet; copyOpen: string[]; copyChanges: CopyChange[]; copyAction?: 'approve' | 'change';
  judged?: Record<string, Verdict>; questions?: number; contentTalk: TalkMessage[]; designTalk: TalkMessage[]; messages: TeamMessage[]; drafts: Record<string, DraftRecord>;
};
export type TeamUpdate = Partial<TeamState>;
