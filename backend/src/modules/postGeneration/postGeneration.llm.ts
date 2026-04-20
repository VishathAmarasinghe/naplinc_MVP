import OpenAI from 'openai';
import { config } from '../../shared/config';

export class OpenAINotConfiguredError extends Error {
  constructor() {
    super('OPENAI_NOT_CONFIGURED');
    this.name = 'OpenAINotConfiguredError';
  }
}

function getClient(): OpenAI {
  const key = config.openai.apiKey;
  if (!key) {
    throw new OpenAINotConfiguredError();
  }
  return new OpenAI({ apiKey: key });
}

function parseJsonFromModelText(text: string): unknown {
  const trimmed = text.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(unfenced) as unknown;
}

export async function chatJson(params: {
  system: string;
  user: string;
  temperature?: number;
}): Promise<unknown> {
  const client = getClient();
  const model = config.openai.model;
  const res = await client.chat.completions.create({
    model,
    temperature: params.temperature ?? 0.45,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: params.system },
      { role: 'user', content: params.user },
    ],
  });
  const content = res.choices[0]?.message?.content;
  if (!content) {
    throw new Error('Model returned empty content');
  }
  return parseJsonFromModelText(content);
}

/**
 * Same contract as {@link chatJson}, but streams tokens and reports accumulated raw JSON
 * so callers can surface partial `post_text` while the model is still writing.
 */
export async function chatJsonStream(params: {
  system: string;
  user: string;
  temperature?: number;
  onChunk: (accumulatedRawJson: string) => void;
}): Promise<unknown> {
  const client = getClient();
  const model = config.openai.model;
  const stream = await client.chat.completions.create({
    model,
    temperature: params.temperature ?? 0.45,
    response_format: { type: 'json_object' },
    stream: true,
    messages: [
      { role: 'system', content: params.system },
      { role: 'user', content: params.user },
    ],
  });

  let full = '';
  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta?.content ?? '';
    if (delta) {
      full += delta;
      params.onChunk(full);
    }
  }
  if (!full.trim()) {
    throw new Error('Model returned empty content');
  }
  return parseJsonFromModelText(full);
}
