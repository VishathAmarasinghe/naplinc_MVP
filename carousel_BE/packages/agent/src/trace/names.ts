import type { LangfuseObservationType } from '@langfuse/tracing';

/**
 * Names in Langfuse. Dashboards and evaluators there find observations by name, so treat these as fixed: a renamed one
 * drops out of saved filters without a warning.
 */

type Step = [name: string, type: LangfuseObservationType];

/** Steps of a run, by the node name of their step events. */
const STEPS: Record<string, Step> = {
  ingest: ['read-source', 'retriever'],
  make_image: ['make-picture', 'span'],
  finalize: ['save-design', 'span'],
  claim_check: ['check-claims', 'evaluator'],
};
export const stepName = (node: string): Step => STEPS[node] ?? [node.replace(/_/g, '-'), 'span'];

/** The one trace of a carousel, and its parts between the user's answers (visual-builder/docs/two-agent-plan.md B8). */
export const TEAM_ROOT = 'make-carousel';
export const TEAM_FIRST_PART = 'until-approval';
/** A draft of one direction, and the polish of a picked one: both sides of their conversation are inside. */
export const TEAM_DRAFT = 'draft';
export const TEAM_POLISH = 'polish';
/** One more slide of the picked look, drawn after the pick. */
export const TEAM_SLIDE = 'slide';
/** A run that a server stop broke off, continued: the event and the part it starts. */
export const TEAM_CONTINUE = { event: 'run-continued', part: 'after-restart' } as const;
/** By the user's answer: the event that shows it, and the part of the run it starts. */
export const TEAM_ANSWERS = {
  question: { event: 'user-answered', part: 'after-answer' },
  approve_copy: { event: 'user-approved-words', part: 'after-approval' },
  change_copy: { event: 'user-asked-for-change', part: 'after-comment' },
  pick_concept: { event: 'user-picked', part: 'after-pick' },
} as const satisfies Record<string, { event: string; part: string }>;

/** Model calls, by the node name in models.json. */
const CALLS: Record<string, string> = {
  content_agent: 'content-think',
  design_agent: 'design-think',
  research: 'search-web',
  image_brief: 'write-image-prompt',
  make_image: 'generate-image',
  restyle: 'generate-restyle',
  chat_agent: 'decide-next-step',
  claim_check: 'judge-claims',
  design_review: 'judge-edit',
};
export const callName = (node: string): string => CALLS[node] ?? `call-${node.replace(/_/g, '-')}`;
