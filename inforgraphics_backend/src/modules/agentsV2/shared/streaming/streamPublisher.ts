import type { AgentsV2StreamEvent } from "../events/pipeline.events";
import { eventTimestamp } from "../events/pipeline.events";
import type { IntentRoute } from "../contracts/intentRoute.schema";
import type { SemanticLayoutSpec } from "../contracts/semanticLayoutSpec.schema";
import type { StrategyStreamEmitPayload } from "../../strategyAgent/strategyToolContext";
import { extractStreamContentDelta } from "./extractStreamContentDelta";

export type StreamSendFn = (event: AgentsV2StreamEvent) => void;

export class StreamPublisher {
  private sentIntentRoute = false;
  private sentStrategyComplete = false;

  constructor(
    private readonly send: StreamSendFn,
    private readonly requestId: string,
    private readonly debugTokens = false
  ) {}

  emit(partial: StrategyStreamEmitPayload): void {
    this.send({
      ...partial,
      requestId: this.requestId,
      timestamp: eventTimestamp(),
    } as AgentsV2StreamEvent);

    if (partial.type === "strategy.complete") {
      this.sentStrategyComplete = true;
    }
  }

  emitLayoutPatch(patch: unknown): void {
    this.emit({ type: "layout.patch", patch: patch as never });
  }

  emitValidationStarted(): void {
    this.emit({ type: "layout.validation.started" });
  }

  emitValidationResult(result: {
    valid: boolean;
    errors?: Array<Record<string, unknown>>;
    fixes?: Array<Record<string, unknown>>;
  }): void {
    if (result.valid) {
      this.emit({ type: "layout.validation.passed" });
    } else {
      this.emit({
        type: "layout.validation.failed",
        errors: result.errors ?? [],
        fixes: result.fixes,
      });
    }
  }

  emitLayoutUpdate(layout: Record<string, unknown>, patchCount?: number): void {
    this.emit({ type: "layout.update", layout, patchCount });
  }

  handleGraphUpdate(update: Record<string, unknown>): void {
    for (const nodeState of Object.values(update)) {
      if (!nodeState || typeof nodeState !== "object") continue;
      const state = nodeState as {
        intentRoute?: IntentRoute | null;
        semanticSpec?: SemanticLayoutSpec | null;
      };

      if (state.intentRoute && !this.sentIntentRoute) {
        this.sentIntentRoute = true;
        this.emit({
          type: "intent.routed",
          route: state.intentRoute,
        });
      }

      if (state.semanticSpec && !this.sentStrategyComplete) {
        this.emit({
          type: "strategy.complete",
          spec: state.semanticSpec,
        });
      }
    }
  }

  handleAgentStreamEvent(ev: {
    event: string;
    name?: string;
    data?: Record<string, unknown>;
  }): void {
    if (ev.event === "on_chat_model_stream" && this.debugTokens) {
      const chunk = ev.data?.chunk;
      const { text, reasoning } = extractStreamContentDelta(chunk);
      if (reasoning) {
        this.emit({ type: "reasoning_delta", text: reasoning });
      }
      if (text) {
        this.emit({ type: "assistant_delta", text });
      }
    }

    if (ev.event === "on_tool_start") {
      this.emit({
        type: "tool_call_started",
        toolName: String(ev.name ?? "tool"),
        toolCallId: String(ev.data?.run_id ?? ""),
        inputPreview: previewJson(ev.data?.input),
      });
    }

    if (ev.event === "on_tool_end") {
      this.emit({
        type: "tool_call_completed",
        toolName: String(ev.name ?? "tool"),
        toolCallId: String(ev.data?.run_id ?? ""),
        preview: previewJson(ev.data?.output),
      });
    }
  }
}

function previewJson(x: unknown, max = 320): string | undefined {
  if (x == null) return undefined;
  try {
    const s = typeof x === "string" ? x : JSON.stringify(x);
    return s.length > max ? `${s.slice(0, max)}…` : s;
  } catch {
    return undefined;
  }
}
