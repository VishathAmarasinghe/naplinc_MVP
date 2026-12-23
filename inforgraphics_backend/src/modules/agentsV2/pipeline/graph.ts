import { END, START, StateGraph } from "@langchain/langgraph";
import { intentRouterNode } from "../intentRouter/intentRouter.node";
import { fallbackSpecNode } from "../strategyAgent/nodes/fallbackSpec.node";
import { strategyAgentNode } from "../strategyAgent/nodes/strategyAgent.node";
import { validateBlueprintNode } from "../strategyAgent/nodes/validateBlueprint.node";
import { validateSpecNode } from "../strategyAgent/nodes/validateSpec.node";
import { layoutPlannerNode } from "../layoutPlanner/nodes/layoutPlanner.node";
import {
  createLayoutScaffoldNode,
  sectionSchedulerNode,
} from "../spatialCompiler/nodes/sectionScheduler.node";
import { spatialCompilerWorkerNode } from "../spatialCompiler/nodes/spatialCompilerWorker.node";
import { patchMergerNode } from "../spatialCompiler/nodes/patchMerger.node";
import { PipelineState } from "../shared/state/pipelineState";
import { normalizeBriefNode } from "./nodes/normalizeBrief.node";

function routeAfterValidate(
  state: typeof PipelineState.State
): "layoutPlanner" | "fallbackSpec" {
  if (state.semanticSpec) return "layoutPlanner";
  return "fallbackSpec";
}

const graph = new StateGraph(PipelineState)
  .addNode("normalizeBrief", normalizeBriefNode)
  .addNode("intentRouter", intentRouterNode)
  .addNode("strategyAgent", strategyAgentNode)
  .addNode("validateBlueprint", validateBlueprintNode)
  .addNode("validateSpec", validateSpecNode)
  .addNode("fallbackSpec", fallbackSpecNode)
  .addNode("layoutPlanner", layoutPlannerNode)
  .addNode("createLayoutScaffold", createLayoutScaffoldNode)
  .addNode("sectionScheduler", sectionSchedulerNode)
  .addNode("spatialCompilerWorker", spatialCompilerWorkerNode)
  .addNode("patchMerger", patchMergerNode)
  .addEdge(START, "normalizeBrief")
  .addEdge("normalizeBrief", "intentRouter")
  .addEdge("intentRouter", "strategyAgent")
  .addEdge("strategyAgent", "validateBlueprint")
  .addEdge("validateBlueprint", "validateSpec")
  .addConditionalEdges("validateSpec", routeAfterValidate, {
    layoutPlanner: "layoutPlanner",
    fallbackSpec: "fallbackSpec",
  })
  .addEdge("fallbackSpec", "layoutPlanner")
  .addEdge("layoutPlanner", "createLayoutScaffold")
  .addEdge("createLayoutScaffold", "sectionScheduler")
  .addEdge("sectionScheduler", "spatialCompilerWorker")
  .addEdge("spatialCompilerWorker", "patchMerger")
  .addEdge("patchMerger", END);

export const compiledPipelineGraph = graph.compile();

export { graph as pipelineGraph };
