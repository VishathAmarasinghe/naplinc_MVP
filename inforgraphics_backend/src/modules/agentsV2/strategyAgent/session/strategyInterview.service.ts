import { nanoid } from "../../../../lib/nanoid";
import { hasLlm } from "../../../../lib/llm";
import type { AgentsV2StreamEvent } from "../../shared/events/pipeline.events";
import { eventTimestamp } from "../../shared/events/pipeline.events";
import { userBriefSchema } from "../../shared/contracts/userBrief.schema";
import type { UserBrief } from "../../shared/contracts/userBrief.schema";
import { routeBrief } from "../../intentRouter/briefRouter";
import { buildFallbackDesignBlueprint } from "../fallback/buildFallbackDesignBlueprint";
import { blueprintToSemanticSpec } from "../services/blueprintToSemanticSpec";
import { designBlueprintToContentPlan } from "../services/designBlueprintToContentPlan";
import { streamPostDesignPipeline } from "../../bodyComposer/streamPostDesignPipeline";
import {
  createStrategySession,
  getStrategySession,
  updateStrategySession,
} from "./strategySession.store";
import type { StartStrategySessionInput } from "./strategySession.types";
import { streamStrategyInterviewTurn } from "./streamStrategyInterviewTurn";
import type { DesignBlueprint } from "../../shared/contracts/designBlueprint.schema";

export function isDeterministicFallbackBlueprint(
  blueprint: DesignBlueprint
): boolean {
  return (
    blueprint.approval?.userOverrides?.includes("deterministic_fallback") ===
      true || /Fallback blueprint/i.test(blueprint.chatSummary ?? "")
  );
}

function briefFromStartInput(input: StartStrategySessionInput): UserBrief {
  const topic =
    input.topic?.trim() ||
    input.message?.trim().slice(0, 200) ||
    "Untitled infographic";
  return userBriefSchema.parse({
    topic,
    audience: input.audience,
    tone: input.tone,
    bullets: input.bullets,
    canvasPreset: input.canvasPreset,
  });
}

export function startStrategySession(input: StartStrategySessionInput) {
  const userBrief = briefFromStartInput(input);
  const intentRoute = routeBrief(userBrief);
  const session = createStrategySession({
    userBrief,
    intentRoute,
  });
  return { session, userBrief, intentRoute };
}

export function getStrategySessionOrThrow(sessionId: string) {
  const session = getStrategySession(sessionId);
  if (!session) {
    throw new Error(`Strategy session not found: ${sessionId}`);
  }
  return session;
}

/** Exported for terminal CLI and tests. */
export async function runStrategyInterviewTurn(params: {
  sessionId: string;
  message: string;
  send: (ev: AgentsV2StreamEvent) => void;
  signal?: AbortSignal;
  emitRunStarted?: boolean;
}): Promise<ReturnType<typeof streamStrategyInterviewTurn>> {
  const session = getStrategySessionOrThrow(params.sessionId);
  if (session.status === "locked") {
    throw new Error(
      "Blueprint is locked. Start a new session or call compile to generate."
    );
  }

  if (params.emitRunStarted) {
    params.send({
      type: "run_started",
      requestId: params.sessionId,
      timestamp: eventTimestamp(),
      topic: session.userBrief.topic,
    });
    if (session.intentRoute) {
      params.send({
        type: "intent.routed",
        requestId: params.sessionId,
        timestamp: eventTimestamp(),
        route: session.intentRoute,
      });
    }
  }

  const result = await streamStrategyInterviewTurn({
    session,
    userMessage: params.message.trim(),
    send: params.send,
    signal: params.signal,
  });

  updateStrategySession(params.sessionId, {
    messages: result.messages,
    draftBlueprint: result.draftBlueprint,
    lockedBlueprint: result.lockedBlueprint,
    semanticSpec: result.semanticSpec,
    status: result.status,
    assistantTextBuffer: result.assistantText,
    gatheredContext: result.gatheredContext,
    agreementSections: result.agreementSections,
    wireframeDocument: result.wireframeDocument,
  });

  return result;
}

export async function runStrategySessionMessageStream(params: {
  sessionId: string;
  message: string;
  send: (ev: AgentsV2StreamEvent) => void;
  signal?: AbortSignal;
}): Promise<void> {
  try {
    await runStrategyInterviewTurn({
      sessionId: params.sessionId,
      message: params.message,
      send: params.send,
      signal: params.signal,
      emitRunStarted: true,
    });
  } catch (err) {
    params.send({
      type: "error",
      requestId: params.sessionId,
      timestamp: eventTimestamp(),
      message: err instanceof Error ? err.message : "Stream failed",
    });
  }
}

/**
 * One SSE connection: start session → each message in `messages` → lock → optional compile.
 * Intended for Postman/curl full-flow testing.
 */
export async function runStrategyFullFlowStream(params: {
  input: import("./strategySession.types").StrategyFullFlowInput;
  send: (ev: AgentsV2StreamEvent) => void;
  signal?: AbortSignal;
  debugTokens?: boolean;
  compile?: boolean;
}): Promise<void> {
  const messages = params.input.messages.map((m) => m.trim()).filter(Boolean);
  if (messages.length === 0) {
    params.send({
      type: "error",
      requestId: "unknown",
      timestamp: eventTimestamp(),
      message: "At least one user message is required in `messages`.",
    });
    return;
  }

  const autoFinalize = params.input.autoFinalize !== false;
  const { session } = startStrategySession(params.input);
  const sessionId = session.sessionId;
  const ts = () => eventTimestamp();

  params.send({
    type: "strategy.flow.started",
    requestId: sessionId,
    timestamp: ts(),
    sessionId,
    topic: session.userBrief.topic,
    turnCount: messages.length,
  });

  params.send({
    type: "strategy.session.started",
    requestId: sessionId,
    timestamp: ts(),
    sessionId,
    topic: session.userBrief.topic,
  });

  let usedFallback = false;

  for (let i = 0; i < messages.length; i++) {
    const userMessage = messages[i]!;
    params.send({
      type: "strategy.turn.started",
      requestId: sessionId,
      timestamp: ts(),
      sessionId,
      turnIndex: i,
      userMessage,
    });

    const result = await runStrategyInterviewTurn({
      sessionId,
      message: userMessage,
      send: params.send,
      signal: params.signal,
      emitRunStarted: i === 0,
    });

    usedFallback = usedFallback || result.usedFallback;

    params.send({
      type: "strategy.turn.complete",
      requestId: sessionId,
      timestamp: ts(),
      sessionId,
    });

    if (result.status === "locked") {
      break;
    }
  }

  const current = getStrategySessionOrThrow(sessionId);
  let locked = current.status === "locked";

  if (!locked && autoFinalize) {
    const finalized = finalizeStrategySession(sessionId);
    locked = true;
    params.send({
      type: "blueprint.locked",
      requestId: sessionId,
      timestamp: ts(),
      blueprint: finalized.blueprint!,
      spec: finalized.spec!,
    });
    params.send({
      type: "strategy.ready_to_generate",
      requestId: sessionId,
      timestamp: ts(),
      sessionId,
      blueprint: finalized.blueprint!,
      spec: finalized.spec!,
      brief: finalized.brief,
    });
  }

  const after = getStrategySessionOrThrow(sessionId);
  const blueprint =
    after.lockedBlueprint ?? after.draftBlueprint ?? buildFallbackDesignBlueprint(
      after.userBrief,
      after.intentRoute ?? routeBrief(after.userBrief)
    );
  const spec =
    after.semanticSpec ??
    blueprintToSemanticSpec(blueprint, {
      intentRoute: after.intentRoute ?? routeBrief(after.userBrief),
      brief: after.userBrief,
    });

  const blueprintIsFallback = isDeterministicFallbackBlueprint(blueprint);

  params.send({
    type: "strategy.interview.complete",
    requestId: sessionId,
    timestamp: ts(),
    sessionId,
    blueprint,
    spec,
    brief: after.userBrief,
    locked,
    usedFallback: usedFallback || blueprintIsFallback,
  });

  params.send({
    type: "strategy.flow.complete",
    requestId: sessionId,
    timestamp: ts(),
    sessionId,
    phase: "interview",
    locked,
  });

  if (params.compile && locked) {
    await compileFromStrategySession({
      sessionId,
      send: params.send,
      signal: params.signal,
      debugTokens: params.debugTokens,
    });
    params.send({
      type: "strategy.flow.complete",
      requestId: sessionId,
      timestamp: ts(),
      sessionId,
      phase: "compile",
      locked: true,
    });
  }
}

export function finalizeStrategySession(sessionId: string): {
  sessionId: string;
  blueprint: NonNullable<ReturnType<typeof getStrategySession>>["lockedBlueprint"];
  spec: NonNullable<ReturnType<typeof getStrategySession>>["semanticSpec"];
  brief: UserBrief;
} {
  const session = getStrategySessionOrThrow(sessionId);
  const route = session.intentRoute ?? routeBrief(session.userBrief);

  let blueprint = session.lockedBlueprint ?? session.draftBlueprint;
  let spec = session.semanticSpec;

  if (!blueprint) {
    blueprint = buildFallbackDesignBlueprint(session.userBrief, route);
  }

  if (!spec) {
    spec = blueprintToSemanticSpec(blueprint, {
      intentRoute: route,
      brief: session.userBrief,
    });
  }

  const locked = {
    ...blueprint,
    approval: {
      ...blueprint.approval,
      status: "locked" as const,
    },
  };

  updateStrategySession(sessionId, {
    lockedBlueprint: locked,
    draftBlueprint: locked,
    semanticSpec: spec,
    status: "locked",
  });

  return {
    sessionId,
    blueprint: locked,
    spec,
    brief: session.userBrief,
  };
}

export async function compileFromStrategySession(params: {
  sessionId: string;
  send: (ev: AgentsV2StreamEvent) => void;
  requestId?: string;
  signal?: AbortSignal;
  debugTokens?: boolean;
}): Promise<void> {
  const finalized = finalizeStrategySession(params.sessionId);
  const requestId = params.requestId ?? nanoid();

  params.send({
    type: "strategy.ready_to_generate",
    requestId,
    timestamp: eventTimestamp(),
    sessionId: params.sessionId,
    blueprint: finalized.blueprint!,
    spec: finalized.spec!,
    brief: finalized.brief,
  });

  params.send({
    type: "blueprint.locked",
    requestId,
    timestamp: eventTimestamp(),
    blueprint: finalized.blueprint!,
    spec: finalized.spec!,
  });

  params.send({
    type: "strategy.complete",
    requestId,
    timestamp: eventTimestamp(),
    spec: finalized.spec!,
  });

  const contentPlan = designBlueprintToContentPlan(
    finalized.blueprint!,
    finalized.brief
  );

  params.send({
    type: "content.planned",
    requestId,
    timestamp: eventTimestamp(),
    sectionCount: contentPlan.sections.length,
    bodySectionCount: contentPlan.sections.filter((s) => s.band === "body")
      .length,
    bands: {
      header: contentPlan.sections.filter((s) => s.band === "header").length,
      body: contentPlan.sections.filter((s) => s.band === "body").length,
      footer: contentPlan.sections.filter((s) => s.band === "footer").length,
    },
  });

  await streamPostDesignPipeline({
    brief: finalized.brief,
    requestId,
    send: params.send,
    signal: params.signal,
    debugTokens: params.debugTokens,
    skipStrategy: true,
    lockedStrategy: {
      semanticSpec: finalized.spec!,
      designBlueprint: finalized.blueprint!,
      contentPlan,
    },
  });
}

export function strategySessionStatus(sessionId: string) {
  const session = getStrategySessionOrThrow(sessionId);
  return {
    sessionId,
    status: session.status,
    topic: session.userBrief.topic,
    hasDraft: Boolean(session.draftBlueprint),
    hasLocked: Boolean(session.lockedBlueprint),
    llmAvailable: hasLlm(),
  };
}
