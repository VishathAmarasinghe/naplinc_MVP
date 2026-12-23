import { HumanMessage } from "@langchain/core/messages";
import { env } from "../../../../config/env";
import { hasLlm } from "../../../../lib/llm";
import type { AgentsV2StreamEvent } from "../../shared/events/pipeline.events";
import { eventTimestamp } from "../../shared/events/pipeline.events";
import type { StrategyStreamEmitPayload } from "../../strategyAgent/strategyToolContext";
import { agentsV2RunConfig } from "../../../../shared/observability/langsmithRunConfig";
import { extractStreamContentDelta } from "../../shared/streaming/extractStreamContentDelta";
import {
  ProcessAnswerStreamParser,
  stripProcessAnswerTags,
} from "../../shared/streaming/processAnswerStreamParser";
import { createDesignAgent } from "../agent/createDesignAgent";
import type { DesignHandoff } from "../services/buildDesignHandoff";
import { buildFallbackDesignDocument } from "../services/buildFallbackDesignDocument";
import { extractDesignDocument } from "../services/extractDesignDocument";
import { normalizeDesignCanvasCss } from "../services/normalizeDesignCanvasCss";
import { validateDesignHtml } from "../services/validateDesignHtml";

export type StreamDesignCreationParams = {
  sessionId: string;
  handoff: DesignHandoff;
  send: (ev: AgentsV2StreamEvent) => void;
  requestId?: string;
  signal?: AbortSignal;
};

export type StreamDesignCreationResult = {
  html: string;
  css: string;
  title: string;
  usedFallback: boolean;
  validationOk: boolean;
  warnings: string[];
};

export async function streamDesignCreation(
  params: StreamDesignCreationParams
): Promise<StreamDesignCreationResult> {
  const { sessionId, handoff } = params;
  const requestId = params.requestId ?? sessionId;
  const ts = () => eventTimestamp();

  const emit = (partial: StrategyStreamEmitPayload) => {
    params.send({
      ...partial,
      requestId,
      timestamp: ts(),
    } as AgentsV2StreamEvent);
  };

  emit({
    type: "design.creation.started",
    sessionId,
    title: handoff.blueprint.title,
    sectionCount: handoff.agreementSections.length,
  });

  const publishDocument = (
    extracted: { html: string; css: string },
    usedFallback: boolean
  ): StreamDesignCreationResult => {
    const css = normalizeDesignCanvasCss(
      extracted.css,
      handoff.canvas.widthPx,
      handoff.canvas.heightPx
    );

    const validation = validateDesignHtml({
      html: extracted.html,
      css,
      widthPx: handoff.canvas.widthPx,
      heightPx: handoff.canvas.heightPx,
    });

    const html = extracted.html;
    const title = handoff.blueprint.title;

    emit({
      type: "composition.document.ready",
      html,
      css,
    });

    emit({
      type: "design.creation.complete",
      sessionId,
      validationOk: validation.ok,
      warnings: validation.warnings.length ? validation.warnings : undefined,
    });

    emit({
      type: "run_finished",
      usedFallback,
      warning: validation.warnings[0],
    });

    emit({
      type: "assistant_delta",
      text: "Design applied to your canvas.",
    });

    return {
      html,
      css,
      title,
      usedFallback,
      validationOk: validation.ok,
      warnings: validation.warnings,
    };
  };

  if (!hasLlm()) {
    emit({
      type: "assistant_delta",
      text: "LLM unavailable — applying a basic styled layout from your approved structure.",
    });
    return publishDocument(buildFallbackDesignDocument(handoff), true);
  }

  const bundle = createDesignAgent(handoff);
  const tagParser = new ProcessAnswerStreamParser();
  let rawModelText = "";
  let answerFromTags = "";

  const emitTag = (channel: "reasoning" | "answer", text: string) => {
    if (!text) return;
    if (channel === "reasoning") {
      emit({ type: "reasoning_delta", text });
    } else {
      answerFromTags += text;
      // HTML/CSS deliverable goes to canvas only — never stream into chat.
    }
  };

  try {
    const stream = await bundle.agent.streamEvents(
      { messages: [new HumanMessage(bundle.userMessage)] },
      {
        version: "v2",
        signal: params.signal,
        recursionLimit: env.CONTENT_STRATEGIST_RECURSION_LIMIT,
        ...agentsV2RunConfig({
          requestId,
          runName: `agents-v2-design-${sessionId}`,
          agent: "design",
          topic: handoff.brief.topic,
          signal: params.signal,
          recursionLimit: env.CONTENT_STRATEGIST_RECURSION_LIMIT,
        }),
      }
    );

    for await (const ev of stream) {
      if (ev.event === "on_chat_model_stream") {
        const { text, reasoning } = extractStreamContentDelta(ev.data?.chunk);
        if (reasoning) {
          emit({ type: "reasoning_delta", text: reasoning });
        }
        if (text) {
          rawModelText += text;
          tagParser.push(text, emitTag);
        }
      }
    }
  } catch {
    emit({
      type: "assistant_delta",
      text: "Design model unavailable — applying a basic styled layout from your approved structure.",
    });
    return publishDocument(buildFallbackDesignDocument(handoff), true);
  }

  tagParser.flush(emitTag);

  const answerText =
    answerFromTags.trim() ||
    stripProcessAnswerTags(rawModelText).trim() ||
    rawModelText.trim();

  if (!answerText) {
    return publishDocument(buildFallbackDesignDocument(handoff), true);
  }

  const extracted = extractDesignDocument(answerText);
  const validation = validateDesignHtml({
    html: extracted.html,
    css: extracted.css,
    widthPx: handoff.canvas.widthPx,
    heightPx: handoff.canvas.heightPx,
  });

  if (!validation.ok) {
    return publishDocument(buildFallbackDesignDocument(handoff), true);
  }

  return publishDocument(extracted, false);
}
