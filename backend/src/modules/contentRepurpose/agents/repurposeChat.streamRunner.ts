import { AIMessage, HumanMessage } from "@langchain/core/messages";
import type { BaseMessage } from "@langchain/core/messages";
import type { ContentRepurposeChatStreamEvent } from "../contentRepurposeChat.events";
import type { RepurposeChatAgent } from "./repurposeChat.agent";

function extractChunkText(chunk: unknown): string {
  if (chunk == null) return "";
  if (typeof chunk === "string") return chunk;
  const anyCh = chunk as { text?: string; content?: unknown };
  if (typeof anyCh.text === "string") return anyCh.text;
  const c = anyCh.content;
  if (typeof c === "string") return c;
  if (Array.isArray(c)) {
    return c
      .map((b) => {
        if (typeof b === "string") return b;
        if (b && typeof b === "object") {
          const o = b as { text?: string };
          if (typeof o.text === "string") return o.text;
        }
        return "";
      })
      .join("");
  }
  return "";
}

function previewJson(x: unknown, max = 320): string {
  try {
    const s = typeof x === "string" ? x : JSON.stringify(x);
    return s.length > max ? `${s.slice(0, max)}…` : s;
  } catch {
    return "";
  }
}

export function buildRepurposeChatMessages(
  history: { role: string; content: string }[]
): BaseMessage[] {
  const out: BaseMessage[] = [];
  for (const m of history.slice(-18)) {
    const content = m.content.trim();
    if (!content) continue;
    if (m.role === "user") out.push(new HumanMessage(content));
    else if (m.role === "assistant") out.push(new AIMessage(content));
  }
  return out;
}

/**
 * Stream a repurpose chat turn via LangChain streamEvents v2.
 */
export async function streamRepurposeChatTurn(params: {
  agent: RepurposeChatAgent;
  messages: BaseMessage[];
  send: (ev: ContentRepurposeChatStreamEvent) => void;
  signal?: AbortSignal;
}): Promise<{
  reply: string;
  citationChunkIds: string[];
  citationHits: { chunk_id: string; file_id: string; filename: string }[];
}> {
  const { agent, messages, send, signal } = params;
  let rawModelText = "";
  const citationChunkIds = new Set<string>();
  const citationHits: { chunk_id: string; file_id: string; filename: string }[] = [];
  const toolSeen = new Set<string>();

  const stream = await agent.streamEvents(
    { messages },
    { version: "v2", recursionLimit: 48, signal }
  );

  for await (const ev of stream) {
    if (ev.event === "on_chat_model_stream") {
      const t = extractChunkText(ev.data?.chunk);
      if (t) {
        rawModelText += t;
        send({ type: "assistant_delta", text: t });
      }
    } else if (ev.event === "on_tool_start") {
      const toolName = typeof ev.name === "string" ? ev.name : "tool";
      const toolCallId = typeof ev.run_id === "string" ? ev.run_id : undefined;
      const key = `${toolName}:${toolCallId ?? ""}`;
      if (!toolSeen.has(key)) {
        toolSeen.add(key);
        send({ type: "tool_call_started", toolName, toolCallId });
      }
    } else if (ev.event === "on_tool_end") {
      const toolName = typeof ev.name === "string" ? ev.name : "tool";
      const toolCallId = typeof ev.run_id === "string" ? ev.run_id : undefined;
      const err = ev.data?.error;
      if (err) {
        send({
          type: "tool_call_error",
          toolName,
          toolCallId,
          message: String(err),
        });
      } else {
        const out = ev.data?.output;
        send({
          type: "tool_call_completed",
          toolName,
          toolCallId,
          preview: previewJson(out),
        });
        if (
          (toolName === "retrieve_in_session" || toolName === "retrieve_in_file") &&
          out
        ) {
          try {
            const parsed = JSON.parse(
              typeof out === "string" ? out : JSON.stringify(out)
            ) as {
              hits?: { chunk_id?: string; file_id?: string; filename?: string }[];
            };
            for (const h of parsed.hits ?? []) {
              if (!h.chunk_id) continue;
              citationChunkIds.add(h.chunk_id);
              citationHits.push({
                chunk_id: h.chunk_id,
                file_id: h.file_id ?? "",
                filename: h.filename?.trim() || "Uploaded document",
              });
            }
          } catch {
            /* ignore */
          }
        }
      }
    }
  }

  const reply =
    rawModelText.trim() ||
    "I could not generate a response. Please try rephrasing your question.";

  return {
    reply,
    citationChunkIds: [...citationChunkIds].slice(0, 12),
    citationHits,
  };
}
