/** Fallback labels for step events that carry none (the generation graph's nodes, spec 05; the design review, 04b). */
const LABELS: Record<string, string> = {
  brief: 'Writing the brief',
  facts: 'Checking the facts',
  concepts: 'Thinking of three concepts',
  design: 'Concept {branch} of 3',
  check: 'Checking concept {branch}',
  fix: 'Fixing concept {branch}',
  convert: 'Making concept {branch} editable',
  export: 'Exporting',
  design_review: 'Reviewing the design',
  load_skill: 'Reading a skill',
};

export function stepLabel(e: { node: string; branch?: string; label?: string }): string {
  if (e.label) return e.label;
  const template = LABELS[e.node];
  return template ? template.replace('{branch}', e.branch ?? '') : e.node;
}
