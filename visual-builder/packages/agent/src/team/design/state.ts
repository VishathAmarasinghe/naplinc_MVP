import type { Concept, LostItem, RunEvent } from '@vb/schema';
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
  stopped: TurnStop | 'error';
};

/** What the design agent works on during a turn; saved with its conversation after every step. */
export type DesignWork = {
  /** The accepted directions. Until there are any, only plan_directions works. */
  concepts: Concept[];
  /** The last refused directions: code settles these when the tries run out. */
  attempt: Concept[] | null;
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
  /** The owner's reference posts, as project files: the level the page is compared with. */
  references: string[];
  /** Assets this draft had made. */
  pictures: string[];
};

export type DesignCtx = { rt: Runtime; s: TeamState; emit(e: RunEvent): void };

export const newWork = (over: Partial<DesignWork> = {}): DesignWork => ({
  concepts: [], attempt: null, conceptId: null, versions: [], current: null, draws: 0, gapAsked: false, submitted: false, lastReview: '', lookedAgain: false, references: [], pictures: [], ...over,
});

/** The direction being drawn and the version it stands at. */
export const conceptOf = (w: DesignWork): Concept => w.concepts.find((c) => c.id === w.conceptId)!;
export const versionOf = (w: DesignWork, n: number | null): PageVersion | null => w.versions.find((v) => v.n === n) ?? null;
