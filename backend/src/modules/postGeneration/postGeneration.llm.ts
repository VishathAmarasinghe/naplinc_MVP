import type { ModelStep } from '../../shared/config/models';
import { openAiClient, stepRequest } from '../../shared/llm/llm';

export { OpenAINotConfiguredError } from '../../shared/llm/llm';

function parseJsonFromModelText(text: string): unknown {
  const trimmed = text.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(unfenced) as unknown;
}

export async function chatJson(params: {
  step: ModelStep;
  system: string;
  user: string;
}): Promise<unknown> {
  const client = openAiClient();
  const request = stepRequest(params.step);
  const res = await client.chat.completions.create({
    ...request.params,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: params.system },
      { role: 'user', content: params.user },
    ],
  }, request.options);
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
  step: ModelStep;
  system: string;
  user: string;
  onChunk: (accumulatedRawJson: string) => void;
}): Promise<unknown> {
  const client = openAiClient();
  const request = stepRequest(params.step);
  const stream = await client.chat.completions.create({
    ...request.params,
    response_format: { type: 'json_object' },
    stream: true,
    messages: [
      { role: 'system', content: params.system },
      { role: 'user', content: params.user },
    ],
  }, request.options);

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
