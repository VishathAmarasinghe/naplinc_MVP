import type { PipelineStateType } from "../shared/state/pipelineState";
import { routeBrief } from "./briefRouter";

export async function intentRouterNode(
  state: PipelineStateType
): Promise<Partial<PipelineStateType>> {
  const intentRoute = routeBrief(state.userBrief);
  return {
    intentRoute,
    completedSteps: [...state.completedSteps, "intentRouter"],
  };
}
