import { ChatOpenAI } from "@langchain/openai";
import { createAgent } from "langchain";
import { env } from "../../../../config/env";
import { buildChatOpenAIConfig } from "../../../../lib/llm";
import type { DesignHandoff } from "../services/buildDesignHandoff";
import {
  buildDesignCreatorSystemPrompt,
  buildDesignCreatorUserMessage,
} from "../prompts/loadSystemPrompt";

export function createDesignAgent(handoff: DesignHandoff) {
  const systemPrompt = buildDesignCreatorSystemPrompt(handoff);
  const userMessage = buildDesignCreatorUserMessage(handoff);

  const model = new ChatOpenAI(
    buildChatOpenAIConfig({
      model: env.LLM_MODEL,
      temperature: env.DESIGN_AGENT_TEMPERATURE,
      reasoning: "none",
    })
  );

  const agent = createAgent({
    model,
    tools: [],
    systemPrompt,
  });

  return { agent, userMessage };
}

export type DesignAgentBundle = ReturnType<typeof createDesignAgent>;
