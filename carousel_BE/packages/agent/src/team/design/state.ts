import { TEAM_LIMITS, type Concept, type CopyChange, type LostItem, type RunEvent } from '@vb/schema';
import type { Runtime } from '../../runtime.ts';
import type { TurnStop } from '../loop.ts';
import type { TeamState } from '../state.ts';

/** One saved version of a draft's page. The page, its picture and its report are in concepts/<id>/versions/<n>/. */
export type PageVersion = {
  n: number;
  by: 'draw' | 'edit';
  /** The version it was made from; null for a page drawn new. */
  from: number | null;
  /** What the designer wrote about the picture before it: what it saw, and what this version does about it. */
  review: string;
  /** What keeps it from being submitted; empty when nothing does. */
  blocked: string[];
  /** An empty stretch large enough to ask about. */
  gap: string | null;
  /** Small labels the designer added to the approved words. */
  added: string[];
  /** What the converter removed. An edit has its own list and the one of the version it came from. */
  lost: LostItem[];
};

export type DraftStop = TurnStop | 'error';

/** How a draft went, kept in the run's state. */
export type DraftRecord = {
  conceptId: string; versions: PageVersion[]; draws: number; pictures: string[];
  /** The version that became the design; null when there was none. */
  used: number | null;
  /** The designer said it was finished and it was accepted. */
  submitted: boolean;
  /** What it wrote with that. */
  lastReview: string;
  /** `error`: the draft broke off. */
  stopped: DraftStop;
  /** Conversations with the content agent, and submits that came back. */
  exchanges: number;
  refusedSubmits: number;
  /** How this draft's words differ from the approved ones, and the facts its content agent added since. */
  wordsChanged: CopyChange[];
  newFacts: string[];
  /** After the pick: how the polish ended, and its first version. Null until it is polished. */
  polish: { stopped: DraftStop; submitted: boolean; from: number | null } | null;
};

/** What the design agent works on during a turn; saved with its conversation after every step. */
export type DesignWork = {
  /** The accepted directions. Until there are any, only plan_directions works. */
  concepts: Concept[];
  /** The last refused directions: code settles these when the tries run out. */
  attempt: Concept[] | null;
  /** Refused plan_directions calls so far (TEAM_LIMITS.directionSteps of them end the planning). */
  planTries: number;
  /** The direction being drawn; null while planning. */
  conceptId: string | null;
  versions: PageVersion[];
  current: number | null;
  draws: number;
  /** The version whose large gap was questioned: the same page is accepted the next time. */
  gapAsked: boolean;
  submitted: boolean;
  lastReview: string;
  /** The one hard look before the first accepted submit: asked once per draft. */
  lookedAgain: boolean;
  /** The moodboard skills it read, and those whose pictures it was shown, in load order (the last ones stay in view). */
  skills: string[];
  boards: string[];
  /** Assets this draft had made. */
  pictures: string[];
  /** A draft, or the polish of a picked one. */
  stage: 'draft' | 'polish';
  /** Whole pages it may have drawn by the end of this stage. */
  drawLimit: number;
  /** Conversations with the content agent so far, the draft and its polish together. */
  exchanges: number;
  /** A message that said too little was sent back already: the next one goes. */
  sentBack: boolean;
  /** The message message_content sent in this turn, for the content agent; null when it sent none. */
  outbox: { text: string; parts: string[] } | null;
  refusedSubmits: number;
};

/** The design agent's name: in Langfuse, in models.json, and in the front matter of the skills meant for it. */
export const DESIGN_AGENT = 'design-agent';

export type DesignCtx = { rt: Runtime; s: TeamState; emit(e: RunEvent): void };

export const newWork = (over: Partial<DesignWork> = {}): DesignWork => ({
  concepts: [], attempt: null, planTries: 0, conceptId: null, versions: [], current: null, draws: 0, gapAsked: false, submitted: false, lastReview: '', lookedAgain: false, skills: [], boards: [], pictures: [],
  stage: 'draft', drawLimit: TEAM_LIMITS.fullDraws, exchanges: 0, sentBack: false, outbox: null, refusedSubmits: 0, ...over,
});

/** The direction being drawn and the version it stands at. */
export const conceptOf = (w: DesignWork): Concept => w.concepts.find((c) => c.id === w.conceptId)!;
export const versionOf = (w: DesignWork, n: number | null): PageVersion | null => w.versions.find((v) => v.n === n) ?? null;
