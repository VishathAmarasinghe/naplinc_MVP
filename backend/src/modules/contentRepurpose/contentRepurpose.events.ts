import type { AnalysisStepId, ContentRepurposeAnalyzeEvent } from "./contentRepurpose.types";
import {
  analyzeProgressChannel,
  isRepurposeAnalyzeQueueEnabled,
  publishAnalyzeProgress,
} from "./contentRepurpose.queue";
import { createRedisSubscriber, isRedisConfigured } from "../../shared/redis/redis";
import {
  publishRepurposeWorkspaceEvent,
  resolveSessionWorkspaceId,
} from "./contentRepurpose.workspaceEvents";

type Listener = (event: ContentRepurposeAnalyzeEvent) => void;

const listenersBySession = new Map<string, Set<Listener>>();

function dispatchLocal(sessionId: string, event: ContentRepurposeAnalyzeEvent): void {
  const set = listenersBySession.get(sessionId);
  if (!set) return;
  for (const listener of set) {
    try {
      listener(event);
    } catch (e) {
      console.error("[contentRepurpose] analyze listener error", e);
    }
  }
  if (event.type === "done" || event.type === "error") {
    listenersBySession.delete(sessionId);
  }
}

export function subscribeAnalyzeEvents(sessionId: string, listener: Listener): () => void {
  if (isRepurposeAnalyzeQueueEnabled() && isRedisConfigured()) {
    const redisSub = createRedisSubscriber();
    const channel = analyzeProgressChannel(sessionId);
    let redisUnsubscribed = false;

    if (!redisSub) {
      return () => undefined;
    }

    void redisSub.subscribe(channel);
    redisSub.on("message", (ch, message) => {
      if (ch !== channel || redisUnsubscribed) return;
      try {
        const event = JSON.parse(message) as ContentRepurposeAnalyzeEvent;
        listener(event);
      } catch (e) {
        console.error("[contentRepurpose] redis analyze event parse error", e);
      }
    });

    return () => {
      if (redisUnsubscribed) return;
      redisUnsubscribed = true;
      void redisSub.unsubscribe(channel).finally(() => {
        void redisSub.quit();
      });
    };
  }

  let set = listenersBySession.get(sessionId);
  if (!set) {
    set = new Set();
    listenersBySession.set(sessionId, set);
  }
  set.add(listener);

  return () => {
    const current = listenersBySession.get(sessionId);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) listenersBySession.delete(sessionId);
  };
}

export function emitAnalyzeHeartbeat(sessionId: string, step: AnalysisStepId): void {
  emitAnalyzeEvent(sessionId, { type: "heartbeat", step, at: new Date().toISOString() });
}

async function mirrorWorkspaceFromAnalyzeEvent(
  sessionId: string,
  event: ContentRepurposeAnalyzeEvent
): Promise<void> {
  const workspaceId = await resolveSessionWorkspaceId(sessionId);
  if (!workspaceId) return;

  if (event.type === "step" && event.status === "started") {
    publishRepurposeWorkspaceEvent(workspaceId, {
      type: "session_step",
      sessionId,
      analysisStep: event.step,
    });
  } else if (event.type === "done") {
    publishRepurposeWorkspaceEvent(workspaceId, { type: "session_ready", sessionId });
  } else if (event.type === "error") {
    publishRepurposeWorkspaceEvent(workspaceId, {
      type: "session_failed",
      sessionId,
      message: event.message,
    });
  }
}

export function emitAnalyzeEvent(sessionId: string, event: ContentRepurposeAnalyzeEvent): void {
  void mirrorWorkspaceFromAnalyzeEvent(sessionId, event);

  if (isRepurposeAnalyzeQueueEnabled() && isRedisConfigured()) {
    void publishAnalyzeProgress(sessionId, event).catch((e) => {
      console.error("[contentRepurpose] redis publish analyze event failed", e);
    });
    return;
  }
  dispatchLocal(sessionId, event);
}
