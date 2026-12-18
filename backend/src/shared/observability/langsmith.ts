import { config } from "../config";

let initialized = false;

export function initializeLangSmith(): void {
  if (initialized) return;
  initialized = true;

  if (!config.langsmith.enabled) return;
  if (!config.langsmith.apiKey) {
    console.warn("LangSmith tracing enabled but API key is missing.");
    return;
  }

  process.env.LANGSMITH_TRACING = "true";
  process.env.LANGCHAIN_TRACING_V2 = "true";
  // Avoid blocking HTTP handlers when LangSmith is slow or unreachable (ideation chat, etc.).
  process.env.LANGCHAIN_CALLBACKS_BACKGROUND =
    process.env.LANGCHAIN_CALLBACKS_BACKGROUND ?? "true";
  process.env.LANGSMITH_API_KEY = config.langsmith.apiKey;
  process.env.LANGCHAIN_API_KEY = config.langsmith.apiKey;
  process.env.LANGSMITH_PROJECT = config.langsmith.project;
  process.env.LANGCHAIN_PROJECT = config.langsmith.project;
  if (config.langsmith.endpoint) {
    process.env.LANGSMITH_ENDPOINT = config.langsmith.endpoint;
    process.env.LANGCHAIN_ENDPOINT = config.langsmith.endpoint;
  }
}
