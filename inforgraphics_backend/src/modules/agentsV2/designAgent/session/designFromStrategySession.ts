import type { AgentsV2StreamEvent } from "../../shared/events/pipeline.events";
import { eventTimestamp } from "../../shared/events/pipeline.events";
import { routeBrief } from "../../intentRouter/briefRouter";
import {
  finalizeStrategySession,
  getStrategySessionOrThrow,
} from "../../strategyAgent/session/strategyInterview.service";
import { updateStrategySession } from "../../strategyAgent/session/strategySession.store";
import { buildDesignHandoff } from "../services/buildDesignHandoff";
import { sectionsToDraftBlueprint } from "../services/sectionsToDraftBlueprint";
import { streamDesignCreation } from "./streamDesignCreation";

function assertDesignReady(sessionId: string) {
  const session = getStrategySessionOrThrow(sessionId);

  if (!session.agreementSections.length) {
    throw new Error("No agreement sections — propose a structure before design.");
  }
  if (!session.wireframeDocument) {
    throw new Error("No wireframe document — emit a wireframe before design.");
  }

  return session;
}

function ensureDraftBlueprint(sessionId: string) {
  const session = getStrategySessionOrThrow(sessionId);
  if (session.draftBlueprint || session.lockedBlueprint) return session;

  const route = session.intentRoute ?? routeBrief(session.userBrief);
  const draft = sectionsToDraftBlueprint(
    session.agreementSections,
    session.userBrief,
    route
  );

  updateStrategySession(sessionId, { draftBlueprint: draft });
  return getStrategySessionOrThrow(sessionId);
}

function emitLockEvents(
  sessionId: string,
  requestId: string,
  send: (ev: AgentsV2StreamEvent) => void
) {
  const finalized = finalizeStrategySession(sessionId);

  send({
    type: "strategy.ready_to_generate",
    requestId,
    timestamp: eventTimestamp(),
    sessionId,
    blueprint: finalized.blueprint!,
    spec: finalized.spec!,
    brief: finalized.brief,
  });

  send({
    type: "blueprint.locked",
    requestId,
    timestamp: eventTimestamp(),
    blueprint: finalized.blueprint!,
    spec: finalized.spec!,
  });

  send({
    type: "strategy.complete",
    requestId,
    timestamp: eventTimestamp(),
    spec: finalized.spec!,
  });

  return finalized;
}

export async function designFromStrategySession(params: {
  sessionId: string;
  send: (ev: AgentsV2StreamEvent) => void;
  signal?: AbortSignal;
  skipFinalize?: boolean;
}): Promise<void> {
  const requestId = params.sessionId;
  assertDesignReady(params.sessionId);

  if (!params.skipFinalize) {
    ensureDraftBlueprint(params.sessionId);
    emitLockEvents(params.sessionId, requestId, params.send);
  } else {
    const session = getStrategySessionOrThrow(params.sessionId);
    if (
      session.status !== "locked" ||
      !session.lockedBlueprint ||
      !session.semanticSpec
    ) {
      ensureDraftBlueprint(params.sessionId);
      emitLockEvents(params.sessionId, requestId, params.send);
    }
  }

  const session = getStrategySessionOrThrow(params.sessionId);
  const blueprint = session.lockedBlueprint ?? session.draftBlueprint;
  const spec = session.semanticSpec;
  const wireframe = session.wireframeDocument;

  if (!blueprint || !spec || !wireframe) {
    throw new Error("Missing blueprint, spec, or wireframe for design handoff.");
  }

  const handoff = buildDesignHandoff({
    brief: session.userBrief,
    gatheredContext: session.gatheredContext,
    agreementSections: session.agreementSections,
    wireframeDocument: wireframe,
    blueprint,
    semanticSpec: spec,
  });

  await streamDesignCreation({
    sessionId: params.sessionId,
    handoff,
    send: params.send,
    requestId,
    signal: params.signal,
  });
}

export async function approveAndDesignFromStrategySession(params: {
  sessionId: string;
  send: (ev: AgentsV2StreamEvent) => void;
  signal?: AbortSignal;
}): Promise<void> {
  await designFromStrategySession({
    sessionId: params.sessionId,
    send: params.send,
    signal: params.signal,
    skipFinalize: false,
  });
}

export async function designOnlyFromStrategySession(params: {
  sessionId: string;
  send: (ev: AgentsV2StreamEvent) => void;
  signal?: AbortSignal;
}): Promise<void> {
  await designFromStrategySession({
    sessionId: params.sessionId,
    send: params.send,
    signal: params.signal,
    skipFinalize: true,
  });
}
