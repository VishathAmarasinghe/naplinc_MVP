import { hasLlm } from "../../../../lib/llm";
import { env } from "../../../../config/env";
import type { IntentRoute } from "../../shared/contracts/intentRoute.schema";
import type { SemanticLayoutSpec } from "../../shared/contracts/semanticLayoutSpec.schema";
import type { SpatialDecisionsDraft } from "../schemas/spatialDecisionsDraft.schema";
import {
  createLayoutPlannerAgent,
  invokeLayoutPlannerAgent,
} from "./createLayoutPlannerAgent";
import {
  createLayoutPlannerToolContext,
  type LayoutPlannerToolContext,
} from "./layoutPlannerToolContext";

export async function runSpatialReasoningEngine(params: {
  requestId: string;
  semanticSpec: SemanticLayoutSpec;
  intentRoute: IntentRoute;
  emit?: LayoutPlannerToolContext["emit"];
  signal?: AbortSignal;
}): Promise<SpatialDecisionsDraft | null> {
  if (!hasLlm()) return null;

  const toolContext = createLayoutPlannerToolContext({
    requestId: params.requestId,
    semanticSpec: params.semanticSpec,
    intentRoute: params.intentRoute,
    emit: params.emit ?? (() => {}),
  });

  try {
    const bundle = createLayoutPlannerAgent({
      semanticSpec: params.semanticSpec,
      intentRoute: params.intentRoute,
      toolContext,
    });

    const draft = await invokeLayoutPlannerAgent(bundle, {
      signal: params.signal,
      recursionLimit: env.LAYOUT_PLANNER_RECURSION_LIMIT,
    });

    return draft;
  } catch {
    return null;
  }
}
