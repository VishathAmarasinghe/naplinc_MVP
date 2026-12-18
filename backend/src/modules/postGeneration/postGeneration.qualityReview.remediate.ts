import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { ChatOpenAI } from '@langchain/openai';
import { z } from 'zod';
import { config } from '../../shared/config';
import { OpenAINotConfiguredError } from './postGeneration.llm';
import {
  POST_QUALITY_LINKEDIN_CHAR_MAX,
  POST_QUALITY_METRICS,
  type PostQualityMetricId,
} from './postGeneration.qualityReview.constants';

export const postQualityRemediateOutputSchema = z.object({
  postText: z.string().min(1),
  notes: z.string(),
});

export type PostQualityRemediateResult = {
  postText: string;
  notes: string;
};

function clampLinkedInLength(text: string): string {
  const t = text.trim();
  if (t.length <= POST_QUALITY_LINKEDIN_CHAR_MAX) return t;
  return t.slice(0, POST_QUALITY_LINKEDIN_CHAR_MAX).trimEnd();
}

function metricTitle(metricId: PostQualityMetricId): string {
  const row = POST_QUALITY_METRICS.find((m) => m.id === metricId);
  return row?.title ?? metricId;
}

function briefContextSnippet(brief: unknown): string {
  if (!brief || typeof brief !== 'object') return '';
  const b = brief as Record<string, unknown>;
  const parts: string[] = [];
  const angle = typeof b.angle === 'string' ? b.angle.trim().slice(0, 400) : '';
  const positioning =
    typeof b.one_line_positioning === 'string' ? b.one_line_positioning.trim().slice(0, 300) : '';
  const title = typeof b.working_title === 'string' ? b.working_title.trim().slice(0, 160) : '';
  if (title) parts.push(`Working title: ${title}`);
  if (positioning) parts.push(`Positioning: ${positioning}`);
  if (angle) parts.push(`Angle: ${angle}`);
  const kp = Array.isArray(b.key_points) ? b.key_points.filter((x): x is string => typeof x === 'string') : [];
  if (kp.length) parts.push(`Key points: ${kp.slice(0, 4).join(' | ').slice(0, 500)}`);
  return parts.join('\n').slice(0, 1200);
}

const REMEDIATE_SYSTEM = `You are a senior LinkedIn editor. Rewrite the user's full post to address specific feedback for ONE quality dimension while preserving overall intent, facts, and voice unless the feedback requires adjustment.

Rules:
- Output a complete replacement post (not a patch snippet).
- Keep LinkedIn-native formatting: short paragraphs; optional bullets when they aid scanning.
- Do not exceed ${POST_QUALITY_LINKEDIN_CHAR_MAX} characters.
- Do not add hashtags unless they were already present and clearly intentional.
- Do not invent statistics, employers, or testimonials.
- JSON only via structured output keys postText and notes (notes = brief editor rationale).`;

export async function runPostQualityRemediateLlm(params: {
  postText: string;
  metricId: PostQualityMetricId;
  improvements: string[];
  brief?: unknown;
}): Promise<PostQualityRemediateResult> {
  if (!config.openai.apiKey) {
    throw new OpenAINotConfiguredError();
  }

  const trimmed = params.postText.trim();
  if (!trimmed) {
    throw new Error('Post text is empty');
  }

  const title = metricTitle(params.metricId);
  const bullets = params.improvements.map((s) => `- ${s.trim()}`).join('\n');
  const ctx = briefContextSnippet(params.brief);

  const user = `Metric focus: ${title} (${params.metricId})

Improvements to apply:
${bullets || '- (none listed — still tighten this dimension without harming others)'}

${ctx ? `Original brief context (keep aligned):\n${ctx}\n\n` : ''}Current post:
---BEGIN_POST---
${trimmed}
---END_POST---

Rewrite the full post now.`;

  const modelName = config.llm.largeModel;
  const model = new ChatOpenAI({
    model: modelName,
    temperature: 0.45,
    apiKey: config.openai.apiKey,
  });

  const structured = model.withStructuredOutput(postQualityRemediateOutputSchema, {
    name: 'linkedin_post_quality_remediate',
  });

  const raw = await structured.invoke([new SystemMessage(REMEDIATE_SYSTEM), new HumanMessage(user)]);

  return {
    postText: clampLinkedInLength(raw.postText),
    notes: raw.notes.trim(),
  };
}
