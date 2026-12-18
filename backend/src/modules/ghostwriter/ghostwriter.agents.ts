import { randomUUID } from 'crypto';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { ChatOpenAI } from '@langchain/openai';
import { config } from '../../shared/config';
import { OpenAINotConfiguredError } from '../postGeneration/postGeneration.llm';
import {
  GHOSTWRITER_MAX_QUESTIONS,
  GHOSTWRITER_LINKEDIN_CHAR_MAX,
  type GhostwriterPostTypeId,
} from './ghostwriter.constants';
import {
  buildContextUserMessage,
  buildDraftUserMessage,
  buildQuestionUserMessage,
  buildSummaryUserMessage,
  GHOSTWRITER_CONTEXT_SYSTEM,
  GHOSTWRITER_DRAFT_SYSTEM,
  GHOSTWRITER_QUESTION_SYSTEM,
  GHOSTWRITER_SUMMARY_SYSTEM,
} from './ghostwriter.prompts';
import {
  ghostwriterDraftLlmSchema,
  ghostwriterNextQuestionLlmSchema,
  ghostwriterStructuredContextLlmSchema,
  ghostwriterSummaryLlmSchema,
  type GhostwriterAnswerDto,
  type GhostwriterQuestionDto,
  type GhostwriterQuestionLlm,
  type GhostwriterSummaryDto,
} from './ghostwriter.schema';

function createChatModel(temperature: number) {
  if (!config.openai.apiKey) {
    throw new OpenAINotConfiguredError();
  }
  return new ChatOpenAI({
    model: config.llm.largeModel,
    temperature,
    apiKey: config.openai.apiKey,
  });
}

function normalizeQuestion(raw: GhostwriterQuestionLlm): GhostwriterQuestionDto {
  const id = raw.id?.trim() || `q_${randomUUID().slice(0, 8)}`;
  const inputType = raw.inputType;
  if (inputType === 'text_with_suggestions') {
    const suggestions = (raw.suggestions ?? []).filter(Boolean).slice(0, 6);
    const out: GhostwriterQuestionDto = {
      id,
      prompt: raw.prompt,
      inputType,
      suggestions,
      allowCustomInput: raw.allowCustomInput !== false,
    };
    if (raw.placeholder) out.placeholder = raw.placeholder;
    return out;
  }
  if (inputType === 'single_select' || inputType === 'multi_select') {
    const options = (raw.options ?? [])
      .filter((o) => o?.id && o?.label)
      .slice(0, 6)
      .map((o) => ({
        id: o.id,
        label: o.label,
        ...(o.description ? { description: o.description } : {}),
      }));
    const out: GhostwriterQuestionDto = {
      id,
      prompt: raw.prompt,
      inputType,
      options,
    };
    if (raw.placeholder) out.placeholder = raw.placeholder;
    if (raw.allowCustomInput != null) out.allowCustomInput = raw.allowCustomInput;
    return out;
  }
  const out: GhostwriterQuestionDto = {
    id,
    prompt: raw.prompt,
    inputType,
  };
  if (raw.placeholder) out.placeholder = raw.placeholder;
  return out;
}

export async function runGhostwriterNextQuestion(params: {
  postType: GhostwriterPostTypeId;
  coreIdea: string;
  answers: GhostwriterAnswerDto[];
  questionIndex: number;
  totalQuestionsAsked: number;
}): Promise<{ done: boolean; question: GhostwriterQuestionDto | null; doneReason?: string }> {
  if (params.totalQuestionsAsked >= GHOSTWRITER_MAX_QUESTIONS) {
    return { done: true, question: null, doneReason: 'Maximum interview length reached.' };
  }

  const structured = createChatModel(0.55).withStructuredOutput(ghostwriterNextQuestionLlmSchema, {
    name: 'ghostwriter_next_question',
  });

  const raw = await structured.invoke([
    new SystemMessage(GHOSTWRITER_QUESTION_SYSTEM),
    new HumanMessage(buildQuestionUserMessage(params)),
  ]);

  if (raw.done || !raw.question) {
    return {
      done: true,
      question: null,
      doneReason: raw.doneReason?.trim() || 'Enough context to draft.',
    };
  }

  return { done: false, question: normalizeQuestion(raw.question) };
}

export async function runGhostwriterStructuredContext(params: {
  postType: GhostwriterPostTypeId;
  coreIdea: string;
  answers: GhostwriterAnswerDto[];
}): Promise<Record<string, unknown>> {
  const structured = createChatModel(0.35).withStructuredOutput(ghostwriterStructuredContextLlmSchema, {
    name: 'ghostwriter_structured_context',
  });

  return (await structured.invoke([
    new SystemMessage(GHOSTWRITER_CONTEXT_SYSTEM),
    new HumanMessage(buildContextUserMessage(params)),
  ])) as Record<string, unknown>;
}

export async function runGhostwriterSummary(params: {
  postType: GhostwriterPostTypeId;
  coreIdea: string;
  answers: GhostwriterAnswerDto[];
  structuredContext: Record<string, unknown>;
}): Promise<GhostwriterSummaryDto> {
  const structured = createChatModel(0.45).withStructuredOutput(ghostwriterSummaryLlmSchema, {
    name: 'ghostwriter_summary',
  });

  const raw = await structured.invoke([
    new SystemMessage(GHOSTWRITER_SUMMARY_SYSTEM),
    new HumanMessage(buildSummaryUserMessage(params)),
  ]);

  const overallSummary = raw.overallSummary.trim();
  const sections = raw.sections
    .map((s) => ({
      title: s.title.trim(),
      detail: s.detail.trim(),
    }))
    .filter((s) => s.title && s.detail);

  return {
    overallSummary,
    sections,
    bullets: sections.map((s) => `${s.title}: ${s.detail.split(/[.!?]/)[0]?.trim() || s.detail.slice(0, 120)}`),
  };
}

export async function runGhostwriterDraft(params: {
  postType: GhostwriterPostTypeId;
  coreIdea: string;
  answers: GhostwriterAnswerDto[];
  structuredContext: Record<string, unknown>;
  summary: GhostwriterSummaryDto;
}): Promise<{ postText: string; hookLine: string; ctaLine: string }> {
  const structured = createChatModel(0.55).withStructuredOutput(ghostwriterDraftLlmSchema, {
    name: 'ghostwriter_draft',
  });

  const raw = await structured.invoke([
    new SystemMessage(GHOSTWRITER_DRAFT_SYSTEM),
    new HumanMessage(buildDraftUserMessage(params)),
  ]);

  let postText = raw.post_text.trim();
  if (postText.length > GHOSTWRITER_LINKEDIN_CHAR_MAX) {
    postText = postText.slice(0, GHOSTWRITER_LINKEDIN_CHAR_MAX).trimEnd();
  }

  return {
    postText,
    hookLine: raw.hook_line.trim(),
    ctaLine: (raw.cta_line ?? '').trim(),
  };
}
