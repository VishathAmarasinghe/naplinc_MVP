import { HumanMessage } from "@langchain/core/messages";
import type { BaseMessage } from "@langchain/core/messages";
import { env } from "../../../config/env";
import { nanoid } from "../../../lib/nanoid";
import { hasLlm } from "../../../lib/llm";
import { createContentStrategistAgent } from "./agent";
import type { ContentStrategistStreamEvent } from "./contentStrategist.events";
import {
  CONTENT_STRATEGIST_DEFAULT_TASK,
  buildContentStrategistHumanContent,
} from "./contentStrategist.constants";
import { extractContentPlanFromMessages } from "./extractContentPlan";
import { buildFallbackContentPlanForBrief } from "./fallback";
import { contentPlanToStrategistHandoff } from "./lib/contentPlanToHandoff";
import type { RunContentStrategistOptions } from "./runContentStrategist";
import { strategistHandoffSchema } from "./schemas/strategistHandoff.schema";
import { userBriefSchema } from "./schemas/strategistHandoff.schema";
import type { ContentPlan, StrategistHandoff, UserBrief } from "./types";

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

function previewJson(x: unknown, max = 480): string {
  try {
    const s = typeof x === "string" ? x : JSON.stringify(x);
    return s.length > max ? `${s.slice(0, max)}…` : s;
  } catch {
    return "";
  }
}

function previewToolInput(input: unknown): string | undefined {
  if (input == null) return undefined;
  const p = previewJson(input, 320);
  return p || undefined;
}

export type StreamContentStrategistParams = {
  brief: UserBrief;
  send: (ev: ContentStrategistStreamEvent) => void;
  runId?: string;
  signal?: AbortSignal;
  options?: RunContentStrategistOptions;
};

export type StreamContentStrategistResult = {
  runId: string;
  contentPlan: ContentPlan;
  handoff: StrategistHandoff;
  chatSummary: string;
  warning?: string;
  usedFallback: boolean;
  messages: BaseMessage[];
};

async function runStreamEvents(
  bundle: ReturnType<typeof createContentStrategistAgent>,
  humanContent: string,
  params: {
    runId: string;
    send: (ev: ContentStrategistStreamEvent) => void;
    signal?: AbortSignal;
    options?: RunContentStrategistOptions;
  }
): Promise<BaseMessage[]> {
  const { runId, send, signal, options } = params;
  const nowIso = () => new Date().toISOString();
  const toolSeen = new Set<string>();
  let lastMessages: BaseMessage[] = [];

  const stream = await bundle.agent.streamEvents(
    { messages: [new HumanMessage(humanContent)] },
    {
      version: "v2",
      signal,
      recursionLimit:
        options?.recursionLimit ?? env.CONTENT_STRATEGIST_RECURSION_LIMIT,
    }
  );

  for await (const ev of stream) {
    if (ev.event === "on_chat_model_stream") {
      const t = extractChunkText(ev.data?.chunk);
      if (t) {
        send({
          type: "assistant_delta",
          runId,
          timestamp: nowIso(),
          text: t,
        });
      }
    } else if (ev.event === "on_tool_start") {
      const toolName = typeof ev.name === "string" ? ev.name : "tool";
      const toolCallId = typeof ev.run_id === "string" ? ev.run_id : undefined;
      const key = `${toolName}:${toolCallId ?? ""}`;
      if (!toolSeen.has(key)) {
        toolSeen.add(key);
        send({
          type: "tool_call_started",
          runId,
          timestamp: nowIso(),
          toolName,
          toolCallId,
          inputPreview: previewToolInput(ev.data?.input),
        });
      }
    } else if (ev.event === "on_tool_end") {
      const toolName = typeof ev.name === "string" ? ev.name : "tool";
      const toolCallId = typeof ev.run_id === "string" ? ev.run_id : undefined;
      const err = ev.data?.error;
      if (err) {
        send({
          type: "tool_call_error",
          runId,
          timestamp: nowIso(),
          toolName,
          toolCallId,
          message: String(err),
        });
      } else {
        send({
          type: "tool_call_completed",
          runId,
          timestamp: nowIso(),
          toolName,
          toolCallId,
          preview: previewJson(ev.data?.output),
        });

        if (toolName === "finalize_content_plan") {
          try {
            const out = JSON.parse(
              typeof ev.data?.output === "string"
                ? ev.data.output
                : previewJson(ev.data?.output)
            ) as {
              ok?: boolean;
              contentPlan?: ContentPlan;
            };
            if (out.ok && out.contentPlan) {
              const sections = out.contentPlan.sections ?? [];
              send({
                type: "content.planned",
                runId,
                timestamp: nowIso(),
                sectionCount: sections.length,
                bodySectionCount: sections.filter((s) => s.band === "body")
                  .length,
                bands: {
                  header: sections.filter((s) => s.band === "header").length,
                  body: sections.filter((s) => s.band === "body").length,
                  footer: sections.filter((s) => s.band === "footer").length,
                },
              });
            }
          } catch {
            /* ignore parse errors */
          }
        }
      }
    } else if (ev.event === "on_chain_end") {
      const output = ev.data?.output as { messages?: BaseMessage[] } | undefined;
      if (output?.messages?.length) {
        lastMessages = output.messages;
      }
    }
  }

  return lastMessages;
}

function finishWithPlan(params: {
  runId: string;
  send: (ev: ContentStrategistStreamEvent) => void;
  contentPlan: ContentPlan;
  usedFallback: boolean;
  warning?: string;
  messages: BaseMessage[];
}): StreamContentStrategistResult {
  const nowIso = () => new Date().toISOString();
  const { runId, send, contentPlan, usedFallback, warning, messages } = params;
  const handoff = strategistHandoffSchema.parse(
    contentPlanToStrategistHandoff(contentPlan)
  );
  const sections = contentPlan.sections;

  send({
    type: "content.planned",
    runId,
    timestamp: nowIso(),
    sectionCount: sections.length,
    bodySectionCount: sections.filter((s) => s.band === "body").length,
    bands: {
      header: sections.filter((s) => s.band === "header").length,
      body: sections.filter((s) => s.band === "body").length,
      footer: sections.filter((s) => s.band === "footer").length,
    },
  });
  send({
    type: "handoff_complete",
    runId,
    timestamp: nowIso(),
    contentPlan,
    handoff,
    chatSummary: contentPlan.chatSummary,
    usedFallback,
  });
  send({
    type: "run_finished",
    runId,
    timestamp: nowIso(),
    warning,
    usedFallback,
  });

  return {
    runId,
    contentPlan,
    handoff,
    chatSummary: contentPlan.chatSummary,
    warning,
    usedFallback,
    messages,
  };
}

/**
 * Streams Agent 1 via LangChain `streamEvents` v2 — live tokens and tool calls over SSE.
 */
export async function streamContentStrategist(
  params: StreamContentStrategistParams
): Promise<StreamContentStrategistResult> {
  const brief = userBriefSchema.parse(params.brief);
  const runId = params.runId ?? nanoid(16);
  const nowIso = () => new Date().toISOString();
  const { send } = params;

  send({
    type: "run_started",
    runId,
    timestamp: nowIso(),
    topic: brief.topic,
  });

  if (!hasLlm()) {
    const contentPlan = buildFallbackContentPlanForBrief(brief);
    return finishWithPlan({
      runId,
      send,
      contentPlan,
      usedFallback: true,
      warning: "OPENAI_API_KEY not configured; used fallback content plan.",
      messages: [],
    });
  }

  const bundle = createContentStrategistAgent({
    brief,
    model: params.options?.model,
    temperature: params.options?.temperature,
  });

  const task = params.options?.task ?? CONTENT_STRATEGIST_DEFAULT_TASK;
  const humanContent = buildContentStrategistHumanContent(task, bundle.userMessage);

  try {
    const messages = await runStreamEvents(bundle, humanContent, {
      runId,
      send,
      signal: params.signal,
      options: params.options,
    });

    const contentPlan =
      bundle.deps.runContext.finalizedContentPlan ??
      extractContentPlanFromMessages(messages);

    if (contentPlan) {
      return finishWithPlan({
        runId,
        send,
        contentPlan,
        usedFallback: false,
        messages,
      });
    }

    const fallback = buildFallbackContentPlanForBrief(brief);
    return finishWithPlan({
      runId,
      send,
      contentPlan: fallback,
      usedFallback: true,
      warning:
        "Agent did not finalize a valid content plan; used fallback template.",
      messages,
    });
  } catch (err) {
    const aborted =
      params.signal?.aborted === true ||
      (err instanceof Error &&
        (err.name === "AbortError" || /aborted/i.test(err.message)));

    if (aborted) {
      throw err;
    }

    const fromContext = bundle.deps.runContext.finalizedContentPlan;
    if (fromContext) {
      return finishWithPlan({
        runId,
        send,
        contentPlan: fromContext,
        usedFallback: false,
        messages: [],
      });
    }

    const message =
      err instanceof Error ? err.message : "Content strategist stream failed";
    const fallback = buildFallbackContentPlanForBrief(brief);
    return finishWithPlan({
      runId,
      send,
      contentPlan: fallback,
      usedFallback: true,
      warning: `LLM error; used fallback: ${message}`,
      messages: [],
    });
  }
}
