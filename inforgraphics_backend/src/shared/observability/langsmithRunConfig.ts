import type { RunnableConfig } from "@langchain/core/runnables";

export type AgentsV2RunConfigParams = {
  requestId: string;
  runName: string;
  agent: "strategy" | "layout-planner" | "section-compiler" | "pipeline" | "design";
  topic?: string;
  sectionId?: string;
  signal?: AbortSignal;
  recursionLimit?: number;
  configurable?: Record<string, unknown>;
};

export function agentsV2RunConfig(
  params: AgentsV2RunConfigParams
): RunnableConfig {
  const tags = ["agents-v2", params.agent];
  if (params.sectionId) tags.push(`section:${params.sectionId}`);

  return {
    runName: params.runName,
    tags,
    metadata: {
      requestId: params.requestId,
      agent: params.agent,
      ...(params.topic ? { topic: params.topic } : {}),
      ...(params.sectionId ? { sectionId: params.sectionId } : {}),
    },
    configurable: {
      thread_id: params.requestId,
      ...params.configurable,
    },
    signal: params.signal,
    recursionLimit: params.recursionLimit,
  };
}
