import { TEAM_LIMITS, type Concept, type CopyChange, type CopySheet, type DesignFinding, type LostItem, type Page, type RunEvent, type StyleSheet } from '@vb/schema';
import { platformFor } from '../../prompts/vars.ts';
import { briefOf } from '../copy.ts';
import { pageWords, stepOf } from '../storyline.ts';
import type { Runtime } from '../../runtime.ts';
import type { TurnStop } from '../loop.ts';
import type { TeamState } from '../state.ts';

/** One saved version of a slide. The slide, its picture and its report are in concepts/<id>/slides/<number>/versions/<n>/. */
export type PageVersion = {
  slideId: string;
  /** Counted per slide, from 1. */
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
  /** The layout and the background of the style sheet it uses. */
  layout: string;
  background: string;
  /** What the slide has to achieve, when it was written with this version; what this change should do; and how it turned out, as the designer said afterwards. */
  goals?: string[];
  expect?: string;
  outcome?: 'better' | 'same' | 'worse';
  /** What the converter removed. An edit has its own list and the one of the version it came from. */
  lost: LostItem[];
};

export type DraftStop = TurnStop | 'error';

/** How a draft went, kept in the run's state. */
export type DraftRecord = {
  conceptId: string; versions: PageVersion[]; draws: number; pictures: string[];
  /** The version of each slide that became the design, by slide id. */
  used: Record<string, number>;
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
  /** Slides that could not be designed: code set their words plainly in the style of the carousel. */
  plain: string[];
  /** After the pick: how the final review ended. Null until then. */
  polish: { stopped: DraftStop; submitted: boolean } | null;
};

/** One slide drawn after the pick, by concept and slide id: what the final review goes on from. */
export type SlideRecord = {
  conceptId: string; slideId: string; versions: PageVersion[]; current: number | null; draws: number; pictures: string[];
  /** How often it was tried, and why the last try left no slide; '' when there is one. */
  tries: number; failure: string; stopped: DraftStop; lastReview: string;
  /** What the other designer still saw when it was finished. */
  open?: string[];
};
export const slideKey = (conceptId: string, slideId: string) => `${conceptId}/${slideId}`;

/** What the design agent works on during a turn; saved with its conversation after every step. */
export type DesignWork = {
  /** The accepted directions. Until there are any, only plan_directions works. */
  concepts: Concept[];
  /** The last refused directions: code settles these when the tries run out. */
  attempt: Concept[] | null;
  /** Refused plan_directions calls so far (TEAM_LIMITS.directionSteps of them end the planning). */
  planTries: number;
  /** Whether it looked through the templates, and how often it was sent to do so (docs/carousel-plan.md 3.3). */
  searched: boolean;
  sentToSearch: number;
  /** The direction being drawn; null while planning. */
  conceptId: string | null;
  /** The slides this stage may draw: two of a look, one after the pick, all in the final review. */
  slides: string[];
  versions: PageVersion[];
  /** The version each slide stands at. */
  current: Record<string, number>;
  draws: number;
  /** Slides whose large gap was questioned: the same page is accepted the next time. */
  gapAsked: string[];
  submitted: boolean;
  lastReview: string;
  /** Rounds with the other designer (critic.ts), the slides as it last saw them, and its points that were open then. */
  critiques: number;
  critiqued: string;
  findings: string[];
  earlier: DesignFinding[];
  /** The moodboard skills it read, and those whose pictures it was shown, in load order (the last ones stay in view). */
  skills: string[];
  boards: string[];
  /** Assets this draft had made. */
  pictures: string[];
  /** A look, one more slide of the picked look, or the final review of all slides. */
  stage: 'draft' | 'slide' | 'polish';
  /** The slides as see_carousel last showed them (their versions): what changed since was not seen together. */
  seen: string;
  /** Whole pages it may have drawn by the end of this stage. */
  drawLimit: number;
  /** Conversations with the content agent so far, the draft and its polish together. */
  exchanges: number;
  /** A message that said too little was sent back already: the next one goes. */
  sentBack: boolean;
  /** The message message_content sent in this turn, for the content agent; null when it sent none. */
  outbox: { text: string; slideId: string; parts: string[] } | null;
  refusedSubmits: number;
};

/** The design agent's name: in Langfuse, in models.json, and in the front matter of the skills meant for it. */
export const DESIGN_AGENT = 'design-agent';

export type DesignCtx = { rt: Runtime; s: TeamState; emit(e: RunEvent): void };

export const newWork = (over: Partial<DesignWork> = {}): DesignWork => ({
  concepts: [], attempt: null, planTries: 0, searched: false, sentToSearch: 0, conceptId: null, slides: [], versions: [], current: {}, draws: 0, gapAsked: [], seen: '', submitted: false, lastReview: '', critiques: 0, critiqued: '', findings: [], earlier: [], skills: [], boards: [], pictures: [],
  stage: 'draft', drawLimit: TEAM_LIMITS.fullDraws, exchanges: 0, sentBack: false, outbox: null, refusedSubmits: 0, ...over,
});

/** The look being drawn, and its style sheet. */
export const conceptOf = (w: DesignWork): Concept => w.concepts.find((c) => c.id === w.conceptId)!;
export const sheetOf = (w: Pick<DesignWork, 'concepts' | 'conceptId'>): StyleSheet => conceptOf(w as DesignWork).style!;
type Versions = Pick<DesignWork, 'versions' | 'current'>;
export const versionOf = (w: Versions, slideId: string, n: number | undefined): PageVersion | null => w.versions.find((v) => v.slideId === slideId && v.n === n) ?? null;
/** The version a slide stands at; null before it is drawn. */
export const currentOf = (w: Versions, slideId: string): PageVersion | null => versionOf(w, slideId, w.current[slideId]);

/** What a tool works with on one slide: the run with that slide's words, and where the slide stands. */
export type SlideAt = { id: string; index: number; total: number; role: NonNullable<Page['role']>; /** The step it is, which it shows as a number. */ step: { n: number; of: number } | null };
export type SlideCtx = DesignCtx & { slide: SlideAt; s: TeamState & { copy: CopySheet } };

export function forSlide(ctx: DesignCtx, slideId: string): SlideCtx {
  const { rt, s } = ctx;
  const story = s.storyline!;
  const index = story.slides.findIndex((x) => x.id === slideId);
  const total = story.slides.length;
  const copy = pageWords(story, slideId);
  return {
    ...ctx, slide: { id: slideId, index, total, role: index === 0 ? 'cover' : index === total - 1 ? 'closing' : 'content', step: stepOf(story, slideId) },
    s: { ...s, copy, brief: briefOf(copy, s.input, platformFor(rt, s.input.platform).slug) },
  };
}
/** The slides of a look: the cover and the first content slide. The second one is the model the others are held to. */
export const lookSlides = (s: Pick<TeamState, 'storyline' | 'modelSlide'>): [string, string] => [s.storyline!.slides[0]!.id, s.modelSlide ?? s.storyline!.slides[1]!.id];
