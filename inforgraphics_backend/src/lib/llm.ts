import { ChatOpenAI } from "@langchain/openai";
import { env } from "../config/env";

export function hasLlm(): boolean {
  return Boolean(env.OPENAI_API_KEY?.trim());
}

export function createChatModel(temperature = 0.4): ChatOpenAI {
  if (!hasLlm()) {
    throw new Error("OPENAI_API_KEY is not configured");
  }
  return new ChatOpenAI({
    apiKey: env.OPENAI_API_KEY,
    model: env.LLM_MODEL,
    temperature,
  });
}
