import { Annotation } from '@langchain/langgraph';
import type { CopyChange, Storyline, TeamMessage } from '@vb/schema';
import type { ContentData } from './content/state.ts';
import type { DesignWork, DraftRecord, SlideRecord } from './design/state.ts';
import type { Verdict } from '../nodes/claimCheck.ts';
import { GraphAnnotation } from '../graph/state.ts';
import type { GraphState } from '../graph/types.ts';
import type { TalkMessage } from './history.ts';

/** A draft's own words: the approved ones, and what its content agent changed or added since. `askLimit`: see ContentCtx. */
export type DraftWords = ContentData & { storyline: Storyline; askLimit: number };

/**
 * What a draft needs to go on after the pick (plan A3): its own copy of both conversations, its words and the designer's
 * work. Each draft has its own, so one cannot disturb another; the picked one continues, the others stay as they are.
 */
export type DraftTalk = {
  designTalk: TalkMessage[]; contentTalk: TalkMessage[]; words: DraftWords;
  /** The messages between the agents, those of the hand-over included. */
  messages: TeamMessage[];
  work: DesignWork;
  /**
   * The question its content agent noted during the draft, asked after the pick, and what the content agent reads about
   * the answer: it changes the words before the other slides are drawn. `message` is null when the user skipped it.
   */
  afterPick: { question: string; message: string | null; /** What the content agent then changed, as the designer reads it. */ news?: string } | null;
};

const last = <T>() => Annotation<T>();
const listOf = <T>() => Annotation<T[]>({ reducer: (_a, b) => b, default: () => [] });

/**
 * The saved state of a run: the graph's keys, and the
 * agents' own (visual-builder/docs/two-agent-plan.md B4). Plain data only, and pictures as file paths.
 */
export const TeamAnnotation = Annotation.Root({
  ...GraphAnnotation.spec,
  /** The words of the carousel, slide by slide. */
  storyline: last<Storyline | undefined>(),
  /** Questions searched on the web so far, and the pages found. */
  searched: last<number | undefined>(),
  found: last<string[] | undefined>(),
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
  /** The other slides of the picked look, by concept and slide id (slideKey). */
  slides: Annotation<Record<string, SlideRecord>>({ reducer: (a, b) => ({ ...a, ...b }), default: () => ({}) }),
  /** Each draft's conversations, words and work, by concept id. */
  talks: Annotation<Record<string, DraftTalk>>({ reducer: (a, b) => ({ ...a, ...b }), default: () => ({}) }),
});

export type TeamState = GraphState & {
  storyline?: Storyline; searched?: number; found?: string[]; copyOpen: string[]; copyChanges: CopyChange[]; copyAction?: 'approve' | 'change';
  judged?: Record<string, Verdict>; questions?: number; contentTalk: TalkMessage[]; designTalk: TalkMessage[]; messages: TeamMessage[]; drafts: Record<string, DraftRecord>;
  slides: Record<string, SlideRecord>;
  /** Changing a finished carousel: the slide the new one is held to, when it is not the second. */
  modelSlide?: string;
  talks: Record<string, DraftTalk>;
};
export type TeamUpdate = Partial<TeamState>;
