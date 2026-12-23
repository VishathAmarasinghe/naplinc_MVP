import { HumanMessage } from "@langchain/core/messages";
import { nanoid } from "../../../lib/nanoid";
import { normalizeStrategistHandoffInput } from "../contentStrategist/lib/handoffNormalize";
import { validateAndFixHandoffIconSemantics } from "../contentStrategist/lib/validateHandoffIcons";
import { strategistHandoffSchema } from "../contentStrategist/schemas/strategistHandoff.schema";
import { createLayoutPartAgent } from "./agent";
import { buildPartTaskMessage } from "./lib/partBrief";
import { compileHandoffLlmStepwise } from "./lib/llmStepwiseOrchestrator";
import type { LlmLayoutPart } from "./lib/partPlan";
import type { LayoutCompilerRunContext } from "./types";
import { MAX_LAYOUT_VALIDATE_ATTEMPTS, PART_AGENT_RECURSION_LIMIT } from "./types";
import type { LayoutCompilerStreamEvent } from "./layoutCompiler.events";
import { layoutCompilerRunInputSchema } from "./schemas/layoutCompilerInput.schema";
import type { LayoutCompilerRunInput, LayoutDocument } from "./types";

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

function parseValidateToolStop(output: unknown): boolean {
  try {
    const raw =
      typeof output === "string" ? JSON.parse(output) : (output as { stopRetrying?: boolean; ok?: boolean });
    const o = raw as { stopRetrying?: boolean; ok?: boolean };
    return o.stopRetrying === true && o.ok !== true;
  } catch {
    return false;
  }
}

function parseSubmitPartSuccess(output: unknown): boolean {
  try {
    let content: string | undefined;
    if (typeof output === "string") {
      content = output;
    } else {
      const wrapped = output as { content?: string; kwargs?: { content?: string } };
      content = wrapped.content ?? wrapped.kwargs?.content;
    }
    if (!content) return false;
    const parsed = JSON.parse(content) as { ok?: boolean };
    return parsed.ok === true;
  } catch {
    return false;
  }
}

export type StreamLlmStepwiseLayoutCompilerParams = {
  input: LayoutCompilerRunInput;
  send: (ev: LayoutCompilerStreamEvent) => void;
  runId?: string;
  signal?: AbortSignal;
  model?: string;
  temperature?: number;
};

export type StreamLlmStepwiseLayoutCompilerResult = {
  runId: string;
  layoutDocument: LayoutDocument;
  chatSummary: string;
  usedFallback: boolean;
};

async function streamPartAgent(
  runContext: LayoutCompilerRunContext,
  part: LlmLayoutPart,
  params: {
    runId: string;
    send: (ev: LayoutCompilerStreamEvent) => void;
    signal?: AbortSignal;
    model?: string;
    temperature?: number;
    retryErrors?: string[];
  }
): Promise<void> {
  runContext.currentPart = part;
  const bundle = createLayoutPartAgent({
    runContext,
    model: params.model,
    temperature: params.temperature,
  });

  const humanContent = buildPartTaskMessage(
    part,
    runContext.handoff,
    runContext,
    params.retryErrors
  );

  const nowIso = () => new Date().toISOString();
  const toolSeen = new Set<string>();
  let partDone = false;

  const stream = await bundle.agent.streamEvents(
    { messages: [new HumanMessage(humanContent)] },
    {
      version: "v2",
      signal: params.signal,
      recursionLimit: PART_AGENT_RECURSION_LIMIT,
    }
  );

  for await (const ev of stream) {
    if (partDone) break;

    if (ev.event === "on_chat_model_stream") {
      if (runContext.completedPartIds.includes(part.partId)) {
        continue;
      }
      const t = extractChunkText(ev.data?.chunk);
      if (t) {
        params.send({
          type: "assistant_delta",
          runId: params.runId,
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
        params.send({
          type: "tool_call_started",
          runId: params.runId,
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
        params.send({
          type: "tool_call_error",
          runId: params.runId,
          timestamp: nowIso(),
          toolName,
          toolCallId,
          message: String(err),
        });
      } else {
        params.send({
          type: "tool_call_completed",
          runId: params.runId,
          timestamp: nowIso(),
          toolName,
          toolCallId,
          preview: previewJson(ev.data?.output),
        });
        if (
          toolName === "validate_layout_document" &&
          parseValidateToolStop(ev.data?.output)
        ) {
          throw new Error(
            `VALIDATE_LIMIT: exceeded ${MAX_LAYOUT_VALIDATE_ATTEMPTS} validation attempts`
          );
        }
        if (toolName === "submit_part_layout" && parseSubmitPartSuccess(ev.data?.output)) {
          partDone = true;
          break;
        }
      }
    }
  }
}

export async function streamLlmStepwiseLayoutCompiler(
  params: StreamLlmStepwiseLayoutCompilerParams
): Promise<StreamLlmStepwiseLayoutCompilerResult> {
  const parsed = layoutCompilerRunInputSchema.parse(params.input);
  let handoff = strategistHandoffSchema.parse(
    normalizeStrategistHandoffInput(parsed.handoff)
  );

  const iconValidation = await validateAndFixHandoffIconSemantics(handoff);
  if (!iconValidation.ok) {
    throw new Error(iconValidation.errors.join("; "));
  }
  handoff = iconValidation.handoff;

  const runId = params.runId ?? nanoid(16);
  const nowIso = () => new Date().toISOString();
  const { send, signal } = params;

  send({
    type: "run_started",
    runId,
    timestamp: nowIso(),
    title: handoff.title,
    mode: "llm_stepwise",
  });

  const { createLayoutScaffold } = await import("./lib/layoutScaffold");
  const { createLayoutCompilerRunContext } = await import("./types");
  const scaffold = createLayoutScaffold(handoff);
  const runContext = createLayoutCompilerRunContext(handoff, scaffold);

  try {
    const { layoutDocument, chatSummary, usedFallback } = await compileHandoffLlmStepwise(
      handoff,
      {
        signal,
        model: params.model,
        temperature: params.temperature,
        runContext,
        invokePart: async (ctx, part, retryErrors) => {
          await streamPartAgent(ctx, part, {
            runId,
            send,
            signal,
            model: params.model,
            temperature: params.temperature,
            retryErrors,
          });
        },
        onProgress: async (ev) => {
          if (ev.phase === "layout_scaffold") {
            runContext.layoutDocument = ev.layoutDocument;
            send({
              type: "layout_scaffold",
              runId,
              timestamp: nowIso(),
              layoutDocument: ev.layoutDocument,
              plannedUnits: ev.units.length,
            });
          } else if (ev.phase === "unit_started") {
            send({
              type: "unit_started",
              runId,
              timestamp: nowIso(),
              unitId: ev.unit.id,
              unitKind: ev.unit.kind,
              sectionId: ev.unit.sectionId,
              parentSectionId: ev.unit.parentSectionId,
              label: ev.unit.label,
              rowStart: ev.rowStart,
              rowSpan: ev.rowSpan,
            });
          } else if (ev.phase === "unit_completed") {
            runContext.layoutDocument = ev.layoutDocument;
            send({
              type: "section_patch",
              runId,
              timestamp: nowIso(),
              sectionId: ev.unit.sectionId,
              unitId: ev.unit.id,
              layoutDocument: ev.layoutDocument,
              validation: ev.validation,
            });
          }
        },
      }
    );

    send({
      type: "layout_complete",
      runId,
      timestamp: nowIso(),
      layoutDocument,
      chatSummary,
      usedFallback,
      mode: "llm_stepwise",
    });
    send({
      type: "run_finished",
      runId,
      timestamp: nowIso(),
      usedFallback,
      mode: "llm_stepwise",
    });

    return { runId, layoutDocument, chatSummary, usedFallback };
  } catch (err) {
    const aborted =
      signal?.aborted === true ||
      (err instanceof Error &&
        (err.name === "AbortError" || /aborted/i.test(err.message)));
    if (aborted) throw err;

    const message = err instanceof Error ? err.message : "LLM stepwise compile failed";
    send({
      type: "error",
      runId,
      timestamp: nowIso(),
      message,
    });
    throw err;
  }
}
