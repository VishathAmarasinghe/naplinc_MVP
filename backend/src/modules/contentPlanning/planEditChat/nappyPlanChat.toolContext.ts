import type { PrismaClient } from "@prisma/client";
import type { NappyPlanChatDraftStore } from "./nappyPlanChat.draftStore";
import type { Agent2Deps } from "../agent2/deps";
import type { PlanEditChatStreamEvent } from "./planEditChat.events";

/** Request-scoped context for Nappy plan-edit tools (IDs from host, never trust model). */
export type NappyPlanChatToolContext = {
  prisma: PrismaClient;
  workspaceId: string;
  planId: string;
  userId: string;
  sessionId: string;
  chatRunId: string;
  /** Latest ContentPlanRun id (for ingestion SSE base). */
  latestPlanRunId: string;
  planTopic: string;
  planGoal: string;
  planPostCount: number;
  store: NappyPlanChatDraftStore;
  deps: Agent2Deps;
  /** Optional intake nested in HTTP `body.scope` for ingestion merge. */
  scopeIntake?: { notes?: string[]; links?: string[]; assetIds?: string[] };
  /** When true, `retrieve_workspace_corpus` is allowed (off by default). */
  allowWorkspaceCorpus: boolean;
  send: (ev: PlanEditChatStreamEvent) => void;
  nowIso: () => string;
  signal?: AbortSignal;
};
