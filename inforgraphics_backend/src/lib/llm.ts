import { ChatOpenAI } from "@langchain/openai";
import type { ChatOpenAIFields } from "@langchain/openai";
import { env } from "../config/env";

export function hasLlm(): boolean {
  return Boolean(env.OPENAI_API_KEY?.trim());
}

/** Models that reject custom temperature (API default only, typically 1). */
export function modelRequiresDefaultTemperature(model: string): boolean {
  const name = model.toLowerCase();
  return (
    /^gpt-5(-|$)/.test(name) ||
    /^o[134](-|$)/.test(name) ||
    name.startsWith("o1-") ||
    name.startsWith("o3-") ||
    name.startsWith("o4-")
  );
}

export type BuildChatOpenAIConfigParams = {
  model?: string;
  temperature: number;
  modelKwargs?: Record<string, unknown>;
  /** Override global reasoning settings (e.g. disable for a specific agent). */
  reasoning?: "inherit" | "none";
};

function resolveReasoningConfig(
  model: string,
  override: BuildChatOpenAIConfigParams["reasoning"]
): ChatOpenAIFields["reasoning"] {
  if (override === "none") return undefined;
  if (env.LLM_REASONING_EFFORT === "none") return undefined;
  if (!modelRequiresDefaultTemperature(model)) return undefined;

  const summary =
    env.LLM_REASONING_SUMMARY === "none"
      ? undefined
      : env.LLM_REASONING_SUMMARY;

  return {
    effort: env.LLM_REASONING_EFFORT,
    ...(summary ? { summary } : {}),
  };
}

/**
 * Build ChatOpenAI init fields. Omits `temperature` when the model only supports the API default.
 */
export function buildChatOpenAIConfig(
  params: BuildChatOpenAIConfigParams
): ChatOpenAIFields {
  if (!hasLlm()) {
    throw new Error("OPENAI_API_KEY is not configured");
  }

  const model = params.model ?? env.LLM_MODEL;
  const config: ChatOpenAIFields = {
    apiKey: env.OPENAI_API_KEY,
    model,
  };

  if (params.modelKwargs) {
    config.modelKwargs = params.modelKwargs;
  }

  const reasoning = resolveReasoningConfig(model, params.reasoning ?? "inherit");
  if (reasoning) {
    config.reasoning = reasoning;
  }

  if (!modelRequiresDefaultTemperature(model)) {
    config.temperature = params.temperature;
  }

  return config;
}

export function createChatModel(temperature = env.LLM_TEMPERATURE): ChatOpenAI {
  return new ChatOpenAI(
    buildChatOpenAIConfig({ temperature })
  );
}
