import { env } from "../../config/env";

let initialized = false;

export function initializeLangSmith(): void {
  if (initialized) return;
  initialized = true;

  if (!env.langsmith.enabled) return;
  if (!env.langsmith.apiKey) {
    console.warn(
      "[langsmith] LANGSMITH_TRACING is enabled but LANGSMITH_API_KEY is missing."
    );
    return;
  }

  process.env.LANGSMITH_TRACING = "true";
  process.env.LANGCHAIN_TRACING_V2 = "true";
  process.env.LANGCHAIN_CALLBACKS_BACKGROUND =
    process.env.LANGCHAIN_CALLBACKS_BACKGROUND ?? "true";
  process.env.LANGSMITH_API_KEY = env.langsmith.apiKey;
  process.env.LANGCHAIN_API_KEY = env.langsmith.apiKey;
  process.env.LANGSMITH_PROJECT = env.langsmith.project;
  process.env.LANGCHAIN_PROJECT = env.langsmith.project;
  if (env.langsmith.endpoint) {
    process.env.LANGSMITH_ENDPOINT = env.langsmith.endpoint;
    process.env.LANGCHAIN_ENDPOINT = env.langsmith.endpoint;
  }
}

export function isLangSmithTracingActive(): boolean {
  return (
    env.langsmith.enabled &&
    Boolean(env.langsmith.apiKey) &&
    process.env.LANGSMITH_TRACING === "true"
  );
}
