import { ChatOpenAI } from '@langchain/openai';
import OpenAI from 'openai';
import { config } from '../config';
import { models, type ModelStep } from '../config/models';

export class OpenAINotConfiguredError extends Error {
  constructor() {
    super('OPENAI_NOT_CONFIGURED');
    this.name = 'OpenAINotConfiguredError';
  }
}

function apiKey(): string {
  if (!config.openai.apiKey) throw new OpenAINotConfiguredError();
  return config.openai.apiKey;
}

let client: OpenAI | undefined;

/** One client for the whole app, so that its connections are used again. */
export function openAiClient(): OpenAI {
  const key = apiKey();
  if (client?.apiKey !== key) client = new OpenAI({ apiKey: key });
  return client!;
}

/** For a direct Chat Completions call without tools: `create({ ...params, messages }, options)`. */
export function stepRequest(step: ModelStep) {
  const { model, effort, timeoutMs, maxRetries } = models.steps[step];
  return {
    params: { model, ...(effort ? { reasoning_effort: effort } : {}) },
    options: { timeout: timeoutMs, maxRetries },
  };
}

/**
 * The LangChain model of a step. `tools: true` for agents: a reasoning model accepts function tools only in the
 * Responses API. Their tool calls come one at a time unless `parallelToolCalls` is set.
 */
export function stepChatModel(step: ModelStep, use: { tools?: boolean; parallelToolCalls?: boolean } = {}): ChatOpenAI {
  const { model, effort, timeoutMs, maxRetries } = models.steps[step];
  return new ChatOpenAI({
    apiKey: apiKey(),
    model,
    timeout: timeoutMs,
    maxRetries,
    ...(effort ? { reasoning: { effort } } : {}),
    ...(use.tools
      ? {
          useResponsesApi: true,
          // OpenAI stores nothing; the model's thinking travels encrypted with the conversation instead.
          zdrEnabled: true,
          modelKwargs: {
            ...(effort ? { include: ['reasoning.encrypted_content'] } : {}),
            ...(use.parallelToolCalls ? {} : { parallel_tool_calls: false }),
          },
        }
      : {}),
  });
}
