import { nanoid } from "../../../../lib/nanoid";
import type {
  StrategySessionRecord,
  StrategySessionStatus,
} from "./strategySession.types";

const sessions = new Map<string, StrategySessionRecord>();

export function createStrategySession(
  partial: Pick<StrategySessionRecord, "userBrief"> &
    Partial<
      Pick<
        StrategySessionRecord,
        | "intentRoute"
        | "draftBlueprint"
        | "gatheredContext"
        | "messages"
      >
    >
): StrategySessionRecord {
  const sessionId = nanoid();
  const now = new Date().toISOString();
  const record: StrategySessionRecord = {
    sessionId,
    userBrief: partial.userBrief,
    intentRoute: partial.intentRoute ?? null,
    messages: partial.messages ?? [],
    gatheredContext: partial.gatheredContext ?? {},
    draftBlueprint: partial.draftBlueprint ?? null,
    lockedBlueprint: null,
    semanticSpec: null,
    status: "active",
    assistantTextBuffer: "",
    agreementSections: [],
    wireframeDocument: null,
    createdAt: now,
    updatedAt: now,
  };
  sessions.set(sessionId, record);
  return record;
}

export function getStrategySession(
  sessionId: string
): StrategySessionRecord | undefined {
  return sessions.get(sessionId);
}

export function updateStrategySession(
  sessionId: string,
  patch: Partial<StrategySessionRecord>
): StrategySessionRecord | undefined {
  const existing = sessions.get(sessionId);
  if (!existing) return undefined;
  const updated: StrategySessionRecord = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  sessions.set(sessionId, updated);
  return updated;
}

export function setStrategySessionStatus(
  sessionId: string,
  status: StrategySessionStatus
): StrategySessionRecord | undefined {
  return updateStrategySession(sessionId, { status });
}

export function listStrategySessions(): string[] {
  return [...sessions.keys()];
}

/** Test helper */
export function clearStrategySessions(): void {
  sessions.clear();
}
