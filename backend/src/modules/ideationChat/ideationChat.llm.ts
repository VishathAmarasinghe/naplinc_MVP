import OpenAI from 'openai';
import { zodResponseFormat } from 'openai/helpers/zod';
import type { z } from 'zod';
import { config } from '../../shared/config';
import { OpenAINotConfiguredError } from '../postGeneration/postGeneration.llm';

/** Per-call ceiling; ideation chat runs 2 structured calls in parallel per turn. */
const IDEATION_CHAT_OPENAI_TIMEOUT_MS = 90_000;

let client: OpenAI | null = null;

function getClient(): OpenAI {
  if (!config.openai.apiKey) {
    throw new OpenAINotConfiguredError();
  }
  if (!client) {
    client = new OpenAI({
      apiKey: config.openai.apiKey,
      timeout: IDEATION_CHAT_OPENAI_TIMEOUT_MS,
      maxRetries: 1,
    });
  }
  return client;
}

/**
 * OpenAI structured outputs for Ideation Chat — avoids LangChain/LangSmith tracing
 * so chat turns are not blocked when LangSmith is slow or unreachable.
 */
export async function ideationChatStructuredOutput<T extends z.ZodTypeAny>(params: {
  schema: T;
  schemaName: string;
  system: string;
  user: string;
  temperature: number;
}): Promise<z.infer<T>> {
  const openai = getClient();
  const completion = await openai.beta.chat.completions.parse({
    model: config.llm.largeModel,
    temperature: params.temperature,
    messages: [
      { role: 'system', content: params.system },
      { role: 'user', content: params.user },
    ],
    response_format: zodResponseFormat(params.schema, params.schemaName),
  });

  const parsed = completion.choices[0]?.message?.parsed;
  if (parsed != null) {
    return parsed as z.infer<T>;
  }

  const refusal = completion.choices[0]?.message?.refusal;
  throw new Error(refusal?.trim() || 'Model returned empty structured response');
}

/** Stream assistant reply tokens (plain text). */
export async function streamIdeationChatReply(params: {
  system: string;
  user: string;
  temperature: number;
  onToken: (chunk: string) => void;
}): Promise<string> {
  const openai = getClient();
  const stream = await openai.chat.completions.create({
    model: config.llm.largeModel,
    temperature: params.temperature,
    stream: true,
    messages: [
      { role: 'system', content: params.system },
      { role: 'user', content: params.user },
    ],
  });

  let full = '';
  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta?.content ?? '';
    if (!delta) continue;
    full += delta;
    params.onToken(delta);
  }

  const trimmed = full.trim();
  if (!trimmed) {
    throw new Error('Model returned empty reply');
  }
  return trimmed;
}
