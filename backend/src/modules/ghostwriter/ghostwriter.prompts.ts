import {
  GHOSTWRITER_MAX_QUESTIONS,
  GHOSTWRITER_POST_TYPE_LABELS,
  type GhostwriterPostTypeId,
} from './ghostwriter.constants';
import {
  LINKEDIN_GHOSTWRITER_INTERVIEW_RULES,
  LINKEDIN_SPECIALIST_ROLE,
  LINKEDIN_WRITING_GUIDELINES,
} from '../postGeneration/postGeneration.linkedinGuidelines';
import type { GhostwriterAnswerDto } from './ghostwriter.schema';

export function postTypeLabel(postType: GhostwriterPostTypeId): string {
  return GHOSTWRITER_POST_TYPE_LABELS[postType] ?? postType;
}

export const GHOSTWRITER_QUESTION_SYSTEM = `${LINKEDIN_SPECIALIST_ROLE}

${LINKEDIN_WRITING_GUIDELINES}

${LINKEDIN_GHOSTWRITER_INTERVIEW_RULES}

You decide the next interview question OR whether enough context exists to write a high-quality post.

Output JSON only via structured schema:
- done: true when no more questions are needed (you have topic, angle, audience/tone signals, and enough story or insight to draft).
- doneReason: one sentence when done=true.
- question: required when done=false — include a unique id (short snake_case), prompt, inputType, and optional suggestions/options/placeholder/allowCustomInput.

Hard limits:
- Maximum ${GHOSTWRITER_MAX_QUESTIONS} questions total in the session; prefer stopping at 4–6 when quality is sufficient.
- Never ask for information already clearly answered in prior answers.
- Align questions with the post type strategy (story arc, educational clarity, opinion stance, etc.).`;

export const GHOSTWRITER_CONTEXT_SYSTEM = `${LINKEDIN_SPECIALIST_ROLE}

${LINKEDIN_WRITING_GUIDELINES}

Extract structured context from the interview answers. Do not invent facts not supported by the user's text.`;

export const GHOSTWRITER_SUMMARY_SYSTEM = `${LINKEDIN_SPECIALIST_ROLE}

${LINKEDIN_WRITING_GUIDELINES}

Produce a rich, user-facing "Here's what I understood" brief BEFORE drafting the LinkedIn post.
The user must feel you deeply absorbed their interview—not skimmed it.

overallSummary (required):
- 2–4 sentences in second person ("you") or inclusive "we" when appropriate.
- Name the post angle, why it matters, and the emotional or strategic payoff for the reader.
- Reference specific themes from their answers (tools, examples, opinions)—not vague abstractions.

sections (required, 5–7 items):
Each section has a short title (3–6 words) and a detail paragraph (3–6 sentences, 80–220 words each).
Use these section titles in order when they apply; skip only if truly irrelevant:
1. "Post angle & hook" — central thesis, opening tension, what the scroll-stopper will be.
2. "Audience & reader payoff" — who this is for and what they should walk away with.
3. "Your story & examples" — concrete moments, tools, workflows, or anecdotes they shared (quote or paraphrase specifics).
4. "Key themes to cover" — main arguments or beats the post must include (numbered sub-points inside detail are OK).
5. "Tone & voice" — how the post should sound; match their vocabulary level and conviction.
6. "Takeaway & CTA intent" — lesson, belief shift, or action; whether to invite comments and how.
7. "What we'll avoid" (optional) — clichés, claims they did not make, or angles to skip.

Rules:
- Pull language and specifics from the interview (e.g. Cursor agents, boilerplate automation, QA)—never invent employers, metrics, or stories they did not give.
- Be descriptive and satisfying to read; avoid one-line generic bullets disguised as paragraphs.
- If an answer was thin, say what you inferred cautiously and what still needs emphasis in the draft.
- Do not output markdown headings in strings; plain text only.`;

export const GHOSTWRITER_DRAFT_SYSTEM = `${LINKEDIN_SPECIALIST_ROLE}

${LINKEDIN_WRITING_GUIDELINES}

Write ONE polished LinkedIn post as plain text (no markdown headings, no HTML).
- Short paragraphs and line breaks for mobile skimming.
- Strong hook in the first line; deliver on the hook by the end.
- Do not exceed 3000 characters unless the story truly requires it.
- No invented statistics, clients, or employers.
- Hashtags only if clearly appropriate (max 3–5 at end); emojis sparingly unless tone demands.
Output JSON: post_text, hook_line, optional cta_line.`;

export function buildQuestionUserMessage(params: {
  postType: GhostwriterPostTypeId;
  coreIdea: string;
  answers: GhostwriterAnswerDto[];
  questionIndex: number;
  totalQuestionsAsked: number;
}): string {
  const answersBlock =
    params.answers.length === 0
      ? '(none yet)'
      : params.answers
          .map((a, i) => {
            const v = Array.isArray(a.value) ? a.value.join(' | ') : a.value;
            return `${i + 1}. [${a.questionId}] ${a.prompt}\n   Answer: ${v}`;
          })
          .join('\n\n');

  return `Post type: ${postTypeLabel(params.postType)} (${params.postType})
Core idea: ${params.coreIdea.trim()}

Questions asked so far: ${params.totalQuestionsAsked} / ${GHOSTWRITER_MAX_QUESTIONS}
Question index (0-based): ${params.questionIndex}

Prior Q&A:
${answersBlock}

Decide the single best next question OR done=true if ready for summary.`;
}

export function buildContextUserMessage(params: {
  postType: GhostwriterPostTypeId;
  coreIdea: string;
  answers: GhostwriterAnswerDto[];
}): string {
  return buildQuestionUserMessage({
    ...params,
    questionIndex: params.answers.length,
    totalQuestionsAsked: params.answers.length,
  });
}

export function buildSummaryUserMessage(params: {
  postType: GhostwriterPostTypeId;
  coreIdea: string;
  answers: GhostwriterAnswerDto[];
  structuredContext: unknown;
}): string {
  return `Post type: ${postTypeLabel(params.postType)}
Core idea: ${params.coreIdea}

Structured context:
${JSON.stringify(params.structuredContext, null, 2)}

Interview:
${buildQuestionUserMessage({
  postType: params.postType,
  coreIdea: params.coreIdea,
  answers: params.answers,
  questionIndex: params.answers.length,
  totalQuestionsAsked: params.answers.length,
})}`;
}

export function buildDraftUserMessage(params: {
  postType: GhostwriterPostTypeId;
  coreIdea: string;
  answers: GhostwriterAnswerDto[];
  structuredContext: unknown;
  summary: {
    overallSummary: string;
    sections: { title: string; detail: string }[];
    bullets?: string[];
  };
}): string {
  const sectionsBlock = params.summary.sections
    .map((s) => `### ${s.title}\n${s.detail}`)
    .join('\n\n');

  return `Post type: ${postTypeLabel(params.postType)}
Core idea: ${params.coreIdea}

Confirmed understanding (overview):
${params.summary.overallSummary}

Confirmed understanding (sections):
${sectionsBlock}

Structured context:
${JSON.stringify(params.structuredContext, null, 2)}

Full interview for reference:
${buildQuestionUserMessage({
  postType: params.postType,
  coreIdea: params.coreIdea,
  answers: params.answers,
  questionIndex: params.answers.length,
  totalQuestionsAsked: params.answers.length,
})}

Write the final LinkedIn post.`;
}
