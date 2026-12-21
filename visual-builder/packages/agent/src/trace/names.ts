import type { LangfuseObservationType } from '@langfuse/tracing';

/**
 * Names in Langfuse. Dashboards and evaluators there find observations by name, so treat these as fixed: a renamed one
 * drops out of saved filters without a warning.
 */

type Step = [name: string, type: LangfuseObservationType];

/** Steps of the generation graph and of a concept's branch, by the node name of their step events. */
const STEPS: Record<string, Step> = {
  ingest: ['read-source', 'retriever'],
  brief: ['write-brief', 'span'],
  facts: ['find-facts', 'span'],
  pick_library: ['pick-references', 'retriever'],
  concepts: ['make-concepts', 'span'],
  make_image: ['make-picture', 'span'],
  design: ['draw-design', 'span'],
  convert: ['convert-design', 'span'],
  check: ['check-layout', 'evaluator'],
  revise: ['review-own-design', 'span'],
  visual_review: ['review-design', 'evaluator'],
  fix: ['fix-design', 'span'],
  fallback: ['redraw-as-block', 'span'],
  build_carousel: ['build-carousel', 'span'],
  finalize: ['save-design', 'span'],
  claim_check: ['check-claims', 'evaluator'],
};
export const stepName = (node: string): Step => STEPS[node] ?? [node.replace(/_/g, '-'), 'span'];

/** Model calls, by the node name in models.json. */
const CALLS: Record<string, string> = {
  brief: 'generate-brief',
  facts: 'extract-facts',
  concepts: 'generate-concepts',
  image_brief: 'write-image-prompt',
  make_image: 'generate-image',
  design: 'generate-design',
  design_page: 'generate-page',
  revise: 'critique-own-design',
  fix: 'generate-fix',
  fallback: 'generate-block',
  restyle: 'generate-restyle',
  chat_agent: 'decide-next-step',
  claim_check: 'judge-claims',
  visual_review: 'judge-design',
  design_review: 'judge-edit',
  library_import: 'describe-reference',
};
export const callName = (node: string): string => CALLS[node] ?? `call-${node.replace(/_/g, '-')}`;
