export type PlanEditPatchOp = {
  op: "replace" | "add" | "remove";
  path: string;
  value?: unknown;
  reason?: string;
};

export type PlanEditChatGraphInput = {
  workspaceId: string;
  planId: string;
  userMessage: string;
  planTopic: string;
  planGoal: string;
  planPostCount: number;
  snapshotFinal: Record<string, unknown>;
  snapshotStrategy: Record<string, unknown> | null;
  /** Serialized transcript rows: { role, content }[] */
  priorMessages?: unknown[];
  /** Phase 3: inject retrieval snippets */
  knowledgeContext?: string;
};
