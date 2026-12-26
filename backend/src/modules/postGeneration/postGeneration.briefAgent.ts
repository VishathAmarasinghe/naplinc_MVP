import { LINKEDIN_TEXT_EDITORIAL_CONTEXT } from './postGeneration.knowledgeContext';
import { chatJson } from './postGeneration.llm';
import {
  getPostTemplateBriefAddendum,
  isPostTemplateId,
} from './postGeneration.postTemplates';
import type { NormalizedTextPostIntake, PostBrief } from './postGeneration.types';

const BRIEF_SYSTEM = `You are a senior LinkedIn editor. Output a single JSON object only (no markdown).
${LINKEDIN_TEXT_EDITORIAL_CONTEXT}

Your job is to produce a structured BRIEF for a downstream writer—not the final post.

Required JSON keys (all must be present):
- working_title: string (internal label for the idea)
- one_line_positioning: string
- audience: object with "description" (string) and "confidence" ("high"|"medium"|"low")
- angle: string (sharp point of view / hook direction)
- key_points: string[] (max 5 items)
- structure_plan: string[] (ordered steps matching the user's contentStyle)
- tone_execution: string[] (how to execute the chosen tone in concrete language habits)
- voice_constraints: string[] (do / don't bullets for the writer)
- cta: object with optional "text" (string) and boolean "assumed" (true if you inferred CTA)
- assumptions: string[] (gaps you filled)
- safety_flags: string[] (e.g. financial_claim, health_claim, comparative_claim—use empty array if none)
- hashtags_suggestion: string[] (respect hashtag policy in count; empty if policy is none)
- link_placeholders: string[] (e.g. "[INSERT_LINK]" if needed)

Rules:
- Respect emojiPolicy and hashtagPolicy only in hashtags_suggestion and in voice_constraints notes; the writer will enforce emoji counts in the draft.
- Do not invent statistics or named customers.
- When sourceContext is non-empty, ground key_points and angle in that material; do not treat it as text to quote verbatim in the post.
`;

function isConfidence(v: unknown): v is 'high' | 'medium' | 'low' {
  return v === 'high' || v === 'medium' || v === 'low';
}

export function coercePostBrief(data: unknown): PostBrief {
  if (!data || typeof data !== 'object') {
    throw new Error('Brief agent returned invalid JSON');
  }
  const o = data as Record<string, unknown>;
  const audienceRaw = o.audience;
  let audience: PostBrief['audience'] = { description: 'General professional audience', confidence: 'medium' };
  if (audienceRaw && typeof audienceRaw === 'object') {
    const a = audienceRaw as Record<string, unknown>;
    const desc = typeof a.description === 'string' ? a.description : audience.description;
    const conf = a.confidence;
    audience = {
      description: desc,
      confidence: isConfidence(conf) ? conf : 'medium',
    };
  }
  const asStringArray = (v: unknown, max: number): string[] => {
    if (!Array.isArray(v)) return [];
    return v.filter((x) => typeof x === 'string').map((x) => (x as string).trim()).filter(Boolean).slice(0, max);
  };
  const ctaRaw = o.cta;
  let cta: PostBrief['cta'] = { assumed: true };
  if (ctaRaw && typeof ctaRaw === 'object') {
    const c = ctaRaw as Record<string, unknown>;
    cta = {
      text: typeof c.text === 'string' ? c.text : undefined,
      assumed: Boolean(c.assumed),
    };
  }
  return {
    working_title: typeof o.working_title === 'string' ? o.working_title : 'Untitled',
    one_line_positioning: typeof o.one_line_positioning === 'string' ? o.one_line_positioning : '',
    audience,
    angle: typeof o.angle === 'string' ? o.angle : '',
    key_points: asStringArray(o.key_points, 5),
    structure_plan: asStringArray(o.structure_plan, 12),
    tone_execution: asStringArray(o.tone_execution, 12),
    voice_constraints: asStringArray(o.voice_constraints, 12),
    cta,
    assumptions: asStringArray(o.assumptions, 20),
    safety_flags: asStringArray(o.safety_flags, 20),
    hashtags_suggestion: asStringArray(o.hashtags_suggestion, 10),
    link_placeholders: asStringArray(o.link_placeholders, 10),
  };
}

export async function runBriefAgent(intake: NormalizedTextPostIntake): Promise<PostBrief> {
  const user = JSON.stringify(intake, null, 2);
  const templateId = intake.templateId ?? '';
  const templateAddendum = isPostTemplateId(templateId) ? getPostTemplateBriefAddendum(templateId) : '';
  const raw = await chatJson({
    step: 'post_brief',
    system: `${BRIEF_SYSTEM}${templateAddendum}`,
    user: `Create the brief from this normalized intake:\n${user}`,
  });
  return coercePostBrief(raw);
}
