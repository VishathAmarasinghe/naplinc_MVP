import type { BaseMessage } from "@langchain/core/messages";
import type { PlanEditChatStreamEvent } from "./planEditChat.events";
import { ProcessAnswerStreamParser, stripProcessAnswerTags, type TagSplitEmit } from "./nappyPlanChat.tagSplit";
import type { NappyPlanChatAgent } from "./nappyPlanChat.agent";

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
          const o = b as { type?: string; text?: string };
          if (typeof o.text === "string") return o.text;
        }
        return "";
      })
      .join("");
  }
  return "";
}

function previewJson(x: unknown, max = 420): string {
  try {
    const s = typeof x === "string" ? x : JSON.stringify(x);
    return s.length > max ? `${s.slice(0, max)}…` : s;
  } catch {
    return "";
  }
}

export type NappyPlanChatStreamBase = {
  chatRunId: string;
  sessionId: string;
  workspaceId: string;
  planId: string;
};

/**
 * Maps LangChain streamEvents v2 → plan edit chat SSE + tag split for reasoning/answer channels.
 */
export async function streamNappyPlanChatTurn(params: {
  agent: NappyPlanChatAgent;
  messages: BaseMessage[];
  send: (ev: PlanEditChatStreamEvent) => void;
  base: NappyPlanChatStreamBase;
  nowIso: () => string;
  signal?: AbortSignal;
}): Promise<{
  rawModelText: string;
  assistantFinal: string;
  toolTrace: Array<Record<string, unknown>>;
  assistantChunks: Array<{ text: string }>;
}> {
  const { agent, messages, send, base, nowIso, signal } = params;
  const tagParser = new ProcessAnswerStreamParser();
  let rawModelText = "";
  const assistantChunks: Array<{ text: string }> = [];
  const toolTrace: Array<Record<string, unknown>> = [];
  const toolSeen = new Set<string>();

  const emitTag: TagSplitEmit = (channel, text) => {
    if (!text) return;
    if (channel === "reasoning") {
      send({
        type: "reasoning_delta",
        ...base,
        timestamp: nowIso(),
        text,
      });
    } else {
      assistantChunks.push({ text });
      send({
        type: "assistant_delta",
        ...base,
        timestamp: nowIso(),
        text,
      });
    }
  };

  const stream = await agent.streamEvents(
    { messages },
    { version: "v2", recursionLimit: 48, signal }
  );

  for await (const ev of stream) {
    if (ev.event === "on_chat_model_stream") {
      const t = extractChunkText(ev.data?.chunk);
      if (t) {
        rawModelText += t;
        tagParser.push(t, emitTag);
      }
    } else if (ev.event === "on_tool_start") {
      const toolName = typeof ev.name === "string" ? ev.name : "tool";
      const toolCallId = typeof ev.run_id === "string" ? ev.run_id : undefined;
      const key = `${toolName}:${toolCallId ?? ""}`;
      if (!toolSeen.has(key)) {
        toolSeen.add(key);
        send({
          type: "tool_call_started",
          ...base,
          timestamp: nowIso(),
          toolName,
          toolCallId,
        });
      }
    } else if (ev.event === "on_tool_end") {
      const toolName = typeof ev.name === "string" ? ev.name : "tool";
      const toolCallId = typeof ev.run_id === "string" ? ev.run_id : undefined;
      const out = ev.data?.output;
      const err = ev.data?.error;
      if (err) {
        send({
          type: "tool_call_error",
          ...base,
          timestamp: nowIso(),
          toolName,
          toolCallId,
          message: String(err),
        });
        toolTrace.push({ tool: toolName, phase: "error", error: String(err) });
      } else {
        send({
          type: "tool_call_completed",
          ...base,
          timestamp: nowIso(),
          toolName,
          toolCallId,
          preview: previewJson(out),
        });
        toolTrace.push({ tool: toolName, phase: "completed" });
      }
    }
  }

  tagParser.flush(emitTag);

  const assistantFinal =
    stripProcessAnswerTags(rawModelText).trim() ||
    stripProcessAnswerTags(assistantChunks.map((c) => c.text).join("")).trim() ||
    "I updated the draft where possible; review the proposed changes below.";

  return { rawModelText, assistantFinal, toolTrace, assistantChunks };
}
