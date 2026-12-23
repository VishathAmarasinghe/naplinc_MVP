import { z } from "zod";
import type { AgentsV2StreamEvent } from "../shared/events/pipeline.events";
import { userBriefSchema } from "../shared/contracts/userBrief.schema";
import { streamPostDesignPipeline } from "../bodyComposer/streamPostDesignPipeline";

/**
 * Full infographic pipeline: ContentPlan → PostDesignSpec → composed HTML/CSS (iframe `/`).
 */
export async function streamFullCompilePipeline(params: {
  brief: z.infer<typeof userBriefSchema>;
  send: (ev: AgentsV2StreamEvent) => void;
  requestId?: string;
  signal?: AbortSignal;
  debugTokens?: boolean;
}) {
  return streamPostDesignPipeline({
    brief: params.brief,
    requestId: params.requestId,
    send: params.send,
    signal: params.signal,
    debugTokens: params.debugTokens,
  });
}

export async function runPipelineCompileFromBrief(
  brief: z.infer<typeof userBriefSchema>,
  options?: { requestId?: string; signal?: AbortSignal; debugTokens?: boolean }
) {
  return streamPostDesignPipeline({
    brief,
    requestId: options?.requestId,
    signal: options?.signal,
    debugTokens: options?.debugTokens,
    send: () => {
      /* non-streaming */
    },
  });
}
