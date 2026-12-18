import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { ChatOpenAI } from '@langchain/openai';
import { config } from '../../shared/config';
import { OpenAINotConfiguredError } from './postGeneration.llm';
import { POST_QUALITY_METRICS } from './postGeneration.qualityReview.constants';
import {
  LINKEDIN_SPECIALIST_ROLE,
  LINKEDIN_WRITING_GUIDELINES,
} from './postGeneration.linkedinGuidelines';
import {
  normalizeLlmQualityReview,
  postQualityLlmOutputSchema,
  sha256Utf8,
  type PostQualityReviewPersisted,
} from './postGeneration.qualityReview.schema';

const SCORER_SYSTEM = `${LINKEDIN_SPECIALIST_ROLE}

Your job in this step is to score ONE LinkedIn draft as an expert editorial reviewer. Use evidence from the text itself (wording, line breaks, structure). Assume mobile-first skimming: the first ~2–3 lines before "See more" disproportionately matter.

${LINKEDIN_WRITING_GUIDELINES}

Scoring rules:
- Ground every strength or improvement in concrete phrases or structural observations from the draft—never generic fluff.
- Reward hooks that combine clarity with tension or curiosity; penalize clickbait that misleads or withholds without payoff.
- Preserve fairness across tones (funny vs analytical vs heartfelt) when voice stays coherent.
- If a criterion truly does not apply (rare), set score to null and give naReason (one sentence). Never invent numeric scores for irrelevant cases.
- Each numeric score must be an integer 0–10.

You MUST output exactly these metricIds once each (no duplicates), in any order:
${POST_QUALITY_METRICS.map((m) => `- ${m.id}: ${m.title}`).join('\n')}

Per metric:
- summary: 2–4 sentences integrating judgment + reasoning tied to the draft.
- strengths: up to 4 bullets (specific positives).
- improvements: up to 4 bullets (specific actionable fixes). Use empty array only when there is nothing meaningful to improve.
- confidence: high | medium | low based on how clear the draft is.

Also output overallSummary: one tight paragraph naming top strengths and the highest-impact fixes.

Rubric anchors (apply consistently):
1) Hook & Opening Impact — opener earns attention pre-"see more"; curiosity without emptiness.
2) Readability & Scannability — short paragraphs, breathing room, simple language, purposeful bullets.
3) Structure & Logical Flow — clear progression; one dominant idea with coherent support.
4) Completeness & Narrative Arc — satisfying arc; hook promise paid off; ending deliberate.
5) Value & Actionability — reader takeaway / usefulness for a professional audience.
6) Specificity & Credibility — concrete examples, numbers where apt; avoids vague platitudes.
7) Authenticity & Voice — human, honest tone; not interchangeable corporate filler.
8) Persuasive Framing & Contrast — helpful juxtaposition / reframes; avoid divisive strawmen.
9) Language Mechanics — grammar, punctuation, spelling, clarity of sentences.
10) Call to Action & Conversation Design — intentional engagement path when appropriate; specific prompts beat vague "Agree?" unless observational post truly needs none (then justify via score/null + naReason).`;

function buildUserMessage(postText: string): string {
  return `Review this LinkedIn post draft. Respect line breaks when judging the above-the-fold opener.

---BEGIN_POST---
${postText}
---END_POST---`;
}

export async function runPostQualityReviewLlm(postText: string): Promise<PostQualityReviewPersisted> {
  if (!config.openai.apiKey) {
    throw new OpenAINotConfiguredError();
  }

  const trimmed = postText.trim();
  if (!trimmed) {
    throw new Error('Post text is empty');
  }

  const modelName = config.llm.largeModel;
  const model = new ChatOpenAI({
    model: modelName,
    temperature: 0.35,
    apiKey: config.openai.apiKey,
  });

  const structured = model.withStructuredOutput(postQualityLlmOutputSchema, {
    name: 'linkedin_post_quality_review',
  });

  const raw = await structured.invoke([
    new SystemMessage(SCORER_SYSTEM),
    new HumanMessage(buildUserMessage(trimmed)),
  ]);

  const hash = sha256Utf8(trimmed);
  return normalizeLlmQualityReview(raw, { model: modelName, postTextSha256: hash });
}
