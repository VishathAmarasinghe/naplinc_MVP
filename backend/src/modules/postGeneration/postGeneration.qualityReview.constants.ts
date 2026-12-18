/** Align with frontend LinkedIn post character ceiling when rewriting drafts. */
export const POST_QUALITY_LINKEDIN_CHAR_MAX = 3000;

export const POST_QUALITY_SCHEMA_VERSION = 1;

/** Canonical metric identifiers (stable API contract). */
export const POST_QUALITY_METRIC_IDS = [
  'hook_opening_impact',
  'readability_scannability',
  'structure_logical_flow',
  'completeness_narrative_arc',
  'value_actionability',
  'specificity_credibility',
  'authenticity_voice',
  'persuasive_framing_contrast',
  'language_mechanics',
  'call_to_action_engagement',
] as const;

export type PostQualityMetricId = (typeof POST_QUALITY_METRIC_IDS)[number];

export function isPostQualityMetricId(id: string): id is PostQualityMetricId {
  return (POST_QUALITY_METRIC_IDS as readonly string[]).includes(id);
}

export const POST_QUALITY_METRICS: ReadonlyArray<{ id: PostQualityMetricId; title: string }> = [
  { id: 'hook_opening_impact', title: 'Hook & Opening Impact' },
  { id: 'readability_scannability', title: 'Readability & Scannability' },
  { id: 'structure_logical_flow', title: 'Structure & Logical Flow' },
  { id: 'completeness_narrative_arc', title: 'Completeness & Narrative Arc' },
  { id: 'value_actionability', title: 'Value & Actionability' },
  { id: 'specificity_credibility', title: 'Specificity & Credibility' },
  { id: 'authenticity_voice', title: 'Authenticity & Voice' },
  { id: 'persuasive_framing_contrast', title: 'Persuasive Framing & Contrast' },
  { id: 'language_mechanics', title: 'Language Mechanics' },
  { id: 'call_to_action_engagement', title: 'Call to Action & Conversation Design' },
];
