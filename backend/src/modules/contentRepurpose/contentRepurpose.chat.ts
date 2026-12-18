import type { DocumentUnderstanding } from "./contentRepurpose.types";
import { createRepurposeChatAgent, invokeRepurposeChatAgent } from "./agents/repurposeChat.agent";

export type DocumentChatParams = {
  userMessage: string;
  understanding: DocumentUnderstanding;
  history: { role: string; content: string }[];
  workspaceId: string;
  sessionId: string;
};

/**
 * ReAct chat over session documents (retrieval + selective read tools).
 */
export async function answerDocumentChat(params: DocumentChatParams): Promise<string> {
  const agent = createRepurposeChatAgent({
    workspaceId: params.workspaceId,
    sessionId: params.sessionId,
    understandingSummary: params.understanding.summary,
  });

  const historyContext =
    params.history.length > 1
      ? `Recent conversation:\n${params.history
          .slice(-6)
          .map((m) => `${m.role}: ${m.content.slice(0, 500)}`)
          .join("\n")}\n\nUser: ${params.userMessage}`
      : params.userMessage;

  const { reply } = await invokeRepurposeChatAgent(agent, {
    userMessage: historyContext,
  });

  return reply;
}

export { createRepurposeChatAgent, invokeRepurposeChatAgent };
