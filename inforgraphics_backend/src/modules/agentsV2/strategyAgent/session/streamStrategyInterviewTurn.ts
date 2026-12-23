import { HumanMessage, type BaseMessage } from "@langchain/core/messages";
import { env } from "../../../../config/env";
import { hasLlm } from "../../../../lib/llm";
import type { AgentsV2StreamEvent } from "../../shared/events/pipeline.events";
import { eventTimestamp } from "../../shared/events/pipeline.events";
import { agentsV2RunConfig } from "../../../../shared/observability/langsmithRunConfig";
import { createStrategyInterviewAgent } from "../agent/createStrategyInterviewAgent";
import {
  createStrategyToolContext,
  type StrategyStreamEmitPayload,
} from "../strategyToolContext";
import type { StrategySessionRecord } from "./strategySession.types";
import { buildFallbackDesignBlueprint } from "../fallback/buildFallbackDesignBlueprint";
import { blueprintToSemanticSpec } from "../services/blueprintToSemanticSpec";
import { executeFinalizeDesignBlueprint } from "../tools/finalizeDesignBlueprint.tool";
import { createStrategyAgentDeps } from "../strategyToolContext";
import { extractStreamContentDelta } from "../../shared/streaming/extractStreamContentDelta";
import {
  ProcessAnswerStreamParser,
  stripProcessAnswerTags,
} from "../../shared/streaming/processAnswerStreamParser";
import {
  countUserTurns,
  ensureWireframeForTurn,
} from "../services/strategyTurnOutcome";

function previewJson(x: unknown, max = 480): string {
  try {
    const s = typeof x === "string" ? x : JSON.stringify(x);
    return s.length > max ? `${s.slice(0, max)}…` : s;
  } catch {
    return "";
  }
}

export type StreamStrategyInterviewTurnParams = {
  session: StrategySessionRecord;
  userMessage: string;
  send: (ev: AgentsV2StreamEvent) => void;
  signal?: AbortSignal;
};

export type StreamStrategyInterviewTurnResult = {
  messages: BaseMessage[];
  assistantText: string;
  gatheredContext: StrategySessionRecord["gatheredContext"];
  draftBlueprint: StrategySessionRecord["draftBlueprint"];
  lockedBlueprint: StrategySessionRecord["lockedBlueprint"];
  semanticSpec: StrategySessionRecord["semanticSpec"];
  agreementSections: StrategySessionRecord["agreementSections"];
  wireframeDocument: StrategySessionRecord["wireframeDocument"];
  status: StrategySessionRecord["status"];
  usedFallback: boolean;
};

export async function streamStrategyInterviewTurn(
  params: StreamStrategyInterviewTurnParams
): Promise<StreamStrategyInterviewTurnResult> {
  const { session, userMessage } = params;
  const sessionId = session.sessionId;
  const route = session.intentRoute;
  if (!route) {
    throw new Error("Session missing intent route.");
  }

  const emit = (partial: StrategyStreamEmitPayload) => {
    params.send({
      ...partial,
      requestId: sessionId,
      timestamp: eventTimestamp(),
    } as AgentsV2StreamEvent);
  };

  const userTurnCount = countUserTurns([...session.messages, new HumanMessage(userMessage)]);

  const toolContext = createStrategyToolContext({
    requestId: sessionId,
    userBrief: session.userBrief,
    intentRoute: route,
    interviewMode: true,
    sessionDraftBlueprint: session.draftBlueprint,
    gatheredContext: session.gatheredContext,
    agreementSections: session.agreementSections,
    wireframeDocument: session.wireframeDocument,
    userTurnCount,
    emit,
  });

  const hadWireframeBeforeTurn = Boolean(session.wireframeDocument);

  let assistantText = "";
  let usedFallback = false;

  if (!hasLlm()) {
    usedFallback = true;
    const blueprint = buildFallbackDesignBlueprint(session.userBrief, route);
    const spec = blueprintToSemanticSpec(blueprint, {
      intentRoute: route,
      brief: session.userBrief,
    });
    const deps = createStrategyAgentDeps(toolContext);
    await executeFinalizeDesignBlueprint(
      { ...blueprint, approval: { status: "locked", iterations: 0, userOverrides: [] } },
      deps
    );
    assistantText =
      "I prepared a default structure from your brief (LLM unavailable). You can approve and generate, or add more detail in a follow-up when the model is available.";
    emit({ type: "assistant_delta", text: assistantText });
    return {
      messages: session.messages,
      assistantText,
      gatheredContext: toolContext.gatheredContext,
      draftBlueprint: toolContext.sessionDraftBlueprint,
      lockedBlueprint: toolContext.finalizedBlueprint,
      semanticSpec: toolContext.finalizedSpec,
      agreementSections: toolContext.agreementSections,
      wireframeDocument: toolContext.wireframeDocument,
      status: "locked",
      usedFallback: true,
    };
  }

  const bundle = createStrategyInterviewAgent({
    sessionId,
    brief: session.userBrief,
    intentRoute: route,
    toolContext,
    draftBlueprint: session.draftBlueprint,
    gatheredContext: session.gatheredContext,
    userTurnCount,
    hasWireframe: hadWireframeBeforeTurn,
  });

  const priorMessages = session.messages;
  const human = new HumanMessage(userMessage);
  const inputMessages = [...priorMessages, human];

  const stream = await bundle.agent.streamEvents(
    { messages: inputMessages },
    {
      version: "v2",
      signal: params.signal,
      recursionLimit: env.CONTENT_STRATEGIST_RECURSION_LIMIT,
      ...agentsV2RunConfig({
        requestId: sessionId,
        runName: `agents-v2-strategy-interview-${sessionId}`,
        agent: "strategy",
        topic: session.userBrief.topic,
        signal: params.signal,
        recursionLimit: env.CONTENT_STRATEGIST_RECURSION_LIMIT,
      }),
    }
  );

  let lastMessages: BaseMessage[] = inputMessages;
  const toolSeen = new Set<string>();
  const tagParser = new ProcessAnswerStreamParser();
  let rawModelText = "";
  let answerFromTags = "";

  const emitTag = (channel: "reasoning" | "answer", text: string) => {
    if (!text) return;
    if (channel === "reasoning") {
      emit({ type: "reasoning_delta", text });
    } else {
      answerFromTags += text;
      assistantText += text;
      emit({ type: "assistant_delta", text });
    }
  };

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
    } else if (ev.event === "on_tool_start") {
      const toolName = typeof ev.name === "string" ? ev.name : "tool";
      const toolCallId = typeof ev.run_id === "string" ? ev.run_id : undefined;
      const key = `${toolName}:${toolCallId ?? ""}`;
      if (!toolSeen.has(key)) {
        toolSeen.add(key);
        emit({
          type: "tool_call_started",
          toolName,
          toolCallId,
          inputPreview: previewJson(ev.data?.input, 320) || undefined,
        });
      }
    } else if (ev.event === "on_tool_end") {
      const toolName = typeof ev.name === "string" ? ev.name : "tool";
      const toolCallId = typeof ev.run_id === "string" ? ev.run_id : undefined;
      emit({
        type: "tool_call_completed",
        toolName,
        toolCallId,
        preview: previewJson(ev.data?.output),
      });
    } else if (ev.event === "on_chain_end") {
      const output = ev.data?.output as { messages?: BaseMessage[] } | undefined;
      if (output?.messages?.length) {
        lastMessages = output.messages;
      }
    }
  }

  tagParser.flush(emitTag);
  // Prefer streamed <answer> tokens; never replace with full raw output (includes process/planning).
  assistantText =
    answerFromTags.trim() ||
    assistantText.trim() ||
    stripProcessAnswerTags(rawModelText).trim();

  const deps = createStrategyAgentDeps(toolContext);
  const repair = ensureWireframeForTurn({
    assistantText,
    userTurnCount,
    gatheredContext: toolContext.gatheredContext,
    brief: session.userBrief,
    route,
    hadWireframeBeforeTurn,
    wireframeEmittedThisTurn: toolContext.wireframeEmittedThisTurn,
    deps,
  });

  if (repair.assistantText !== assistantText) {
    assistantText = repair.assistantText;
    emit({ type: "assistant_delta", text: `\n${repair.assistantText}` });
  }

  if (toolContext.sessionDraftBlueprint && !toolContext.finalizedBlueprint) {
    toolContext.finalizedBlueprint = null;
  }

  const status = toolContext.finalizedBlueprint ? "locked" : "active";

  emit({
    type: "strategy.turn.complete",
    sessionId,
    assistantText: assistantText || undefined,
  });

  return {
    messages: lastMessages,
    assistantText,
    gatheredContext: toolContext.gatheredContext,
    draftBlueprint:
      toolContext.sessionDraftBlueprint ?? toolContext.finalizedBlueprint,
    lockedBlueprint: toolContext.finalizedBlueprint,
    semanticSpec: toolContext.finalizedSpec,
    agreementSections: toolContext.agreementSections,
    wireframeDocument: toolContext.wireframeDocument,
    status,
    usedFallback,
  };
}
