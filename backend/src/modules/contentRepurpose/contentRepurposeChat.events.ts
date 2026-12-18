export type ContentRepurposeChatStreamEvent =
  | { type: "assistant_delta"; text: string }
  | {
      type: "tool_call_started";
      toolName: string;
      toolCallId?: string;
    }
  | {
      type: "tool_call_completed";
      toolName: string;
      toolCallId?: string;
      preview?: string;
    }
  | {
      type: "tool_call_error";
      toolName: string;
      toolCallId?: string;
      message: string;
    }
  | {
      type: "done";
      message: {
        id: string;
        role: "assistant";
        content: string;
        createdAt: string;
        sources?: { title: string; fileId: string }[];
      };
      citationChunkIds?: string[];
      sources?: { title: string; fileId: string }[];
    }
  | { type: "error"; message: string };
