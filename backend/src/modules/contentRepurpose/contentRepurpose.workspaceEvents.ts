import prisma from "../../shared/database/prisma";
import {
  createRedisSubscriber,
  getRedisPublisher,
  isRedisConfigured,
} from "../../shared/redis/redis";
import { isRepurposeAnalyzeQueueEnabled } from "./contentRepurpose.queue";

export type RepurposeWorkspaceSessionEvent =
  | {
      type: "session_analyzing";
      sessionId: string;
      sourceType: "documents" | "web" | "notes";
      label: string;
      previewUrl: string | null;
      previewLabel: string | null;
      analysisStep: string | null;
    }
  | { type: "session_step"; sessionId: string; analysisStep: string }
  | { type: "session_ready"; sessionId: string }
  | { type: "session_failed"; sessionId: string; message: string };

type WorkspaceListener = (event: RepurposeWorkspaceSessionEvent) => void;

const listenersByWorkspace = new Map<string, Set<WorkspaceListener>>();
const workspaceIdBySession = new Map<string, string>();

export function workspaceSessionsChannel(workspaceId: string): string {
  return `content-repurpose:workspace:${workspaceId}`;
}

export async function resolveSessionWorkspaceId(sessionId: string): Promise<string | null> {
  const cached = workspaceIdBySession.get(sessionId);
  if (cached) return cached;
  const row = await prisma.contentRepurposeSession.findUnique({
    where: { id: sessionId },
    select: { workspaceId: true },
  });
  if (!row) return null;
  workspaceIdBySession.set(sessionId, row.workspaceId);
  return row.workspaceId;
}

function dispatchLocalWorkspace(workspaceId: string, event: RepurposeWorkspaceSessionEvent): void {
  const set = listenersByWorkspace.get(workspaceId);
  if (!set) return;
  for (const listener of set) {
    try {
      listener(event);
    } catch (e) {
      console.error("[contentRepurpose] workspace listener error", e);
    }
  }
}

export function publishRepurposeWorkspaceEvent(
  workspaceId: string,
  event: RepurposeWorkspaceSessionEvent
): void {
  if (event.type === "session_ready" || event.type === "session_failed") {
    workspaceIdBySession.delete(event.sessionId);
  }

  if (isRepurposeAnalyzeQueueEnabled() && isRedisConfigured()) {
    const redis = getRedisPublisher();
    if (redis) {
      void redis
        .publish(workspaceSessionsChannel(workspaceId), JSON.stringify(event))
        .catch((e) => {
          console.error("[contentRepurpose] workspace redis publish failed", e);
        });
    }
    return;
  }

  dispatchLocalWorkspace(workspaceId, event);
}

export function subscribeRepurposeWorkspaceEvents(
  workspaceId: string,
  listener: WorkspaceListener
): () => void {
  if (isRepurposeAnalyzeQueueEnabled() && isRedisConfigured()) {
    const redisSub = createRedisSubscriber();
    const channel = workspaceSessionsChannel(workspaceId);
    let closed = false;

    if (!redisSub) {
      return () => undefined;
    }

    void redisSub.subscribe(channel);
    redisSub.on("message", (ch, message) => {
      if (ch !== channel || closed) return;
      try {
        listener(JSON.parse(message) as RepurposeWorkspaceSessionEvent);
      } catch (e) {
        console.error("[contentRepurpose] workspace event parse error", e);
      }
    });

    return () => {
      if (closed) return;
      closed = true;
      void redisSub.unsubscribe(channel).finally(() => {
        void redisSub.quit();
      });
    };
  }

  let set = listenersByWorkspace.get(workspaceId);
  if (!set) {
    set = new Set();
    listenersByWorkspace.set(workspaceId, set);
  }
  set.add(listener);

  return () => {
    const current = listenersByWorkspace.get(workspaceId);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) listenersByWorkspace.delete(workspaceId);
  };
}
