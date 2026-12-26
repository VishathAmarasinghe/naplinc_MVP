import { zodResponseFormat } from 'openai/helpers/zod';
import type { z } from 'zod';
import type { ModelStep } from '../../shared/config/models';
import { openAiClient, stepRequest } from '../../shared/llm/llm';

/**
 * OpenAI structured outputs for Ideation Chat — avoids LangChain/LangSmith tracing
 * so chat turns are not blocked when LangSmith is slow or unreachable.
 */
export async function ideationChatStructuredOutput<T extends z.ZodTypeAny>(params: {
  step: ModelStep;
  schema: T;
  schemaName: string;
  system: string;
  user: string;
}): Promise<z.infer<T>> {
  const openai = openAiClient();
  const request = stepRequest(params.step);
  const completion = await openai.beta.chat.completions.parse({
    ...request.params,
    messages: [
      { role: 'system', content: params.system },
      { role: 'user', content: params.user },
    ],
    response_format: zodResponseFormat(params.schema, params.schemaName),
  }, request.options);

  const parsed = completion.choices[0]?.message?.parsed;
  if (parsed != null) {
    return parsed as z.infer<T>;
  }

  const refusal = completion.choices[0]?.message?.refusal;
  throw new Error(refusal?.trim() || 'Model returned empty structured response');
}

/** Stream assistant reply tokens (plain text). */
export async function streamIdeationChatReply(params: {
  step: ModelStep;
  system: string;
  user: string;
  onToken: (chunk: string) => void;
}): Promise<string> {
  const openai = openAiClient();
  const request = stepRequest(params.step);
  const stream = await openai.chat.completions.create({
    ...request.params,
    stream: true,
    messages: [
      { role: 'system', content: params.system },
      { role: 'user', content: params.user },
    ],
  }, request.options);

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
