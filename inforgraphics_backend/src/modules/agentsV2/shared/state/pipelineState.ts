import { Annotation } from "@langchain/langgraph";
import type { BaseMessage } from "@langchain/core/messages";
import type { UserBrief } from "../contracts/userBrief.schema";
import type { IntentRoute } from "../contracts/intentRoute.schema";
import type {
  PartialSection,
  SemanticLayoutSpec,
} from "../contracts/semanticLayoutSpec.schema";
import type { ContentPlan } from "../../../agents/contentStrategist/schemas/contentPlan.schema";
import type {
  BlueprintSection,
  DesignBlueprint,
} from "../contracts/designBlueprint.schema";
import type { SpatialBlueprint } from "../../layoutPlanner/schemas/spatialBlueprint.schema";
import type { LayoutPatch } from "../../patchEngine/schemas/layoutPatch.schema";
import type { SectionCompileJob } from "../../spatialCompiler/input/planSectionCompileJobs";

export type PipelineGraphConfig = {
  toolContext?: import("../../strategyAgent/strategyToolContext").StrategyToolContext;
  streamPublisher?: import("../streaming/streamPublisher").StreamPublisher;
  layoutPlannerEmit?: import("../../layoutPlanner/agent/layoutPlannerToolContext").LayoutPlannerToolContext["emit"];
  debugTokens?: boolean;
};

export const PipelineState = Annotation.Root({
  requestId: Annotation<string>,
  userBrief: Annotation<UserBrief>,
  intentRoute: Annotation<IntentRoute | null>,
  contentPlan: Annotation<ContentPlan | null>,
  designBlueprint: Annotation<DesignBlueprint | null>,
  semanticSpec: Annotation<SemanticLayoutSpec | null>,
  draftBlueprintSections: Annotation<
    Record<string, Partial<BlueprintSection> & { id: string }>
  >,
  draftSections: Annotation<Record<string, PartialSection>>,
  messages: Annotation<BaseMessage[]>,
  completedSteps: Annotation<string[]>,
  error: Annotation<string | null>,
  usedFallback: Annotation<boolean>,
  /** Layout planner output */
  layoutPlan: Annotation<SpatialBlueprint | null>,
  layout: Annotation<Record<string, unknown> | null>,
  compileJobs: Annotation<SectionCompileJob[]>,
  pendingPatches: Annotation<LayoutPatch[]>,
  sectionErrors: Annotation<Record<string, string>>,
  completedParts: Annotation<string[]>,
  validation: Annotation<Record<string, unknown> | null>,
});

export type PipelineStateType = typeof PipelineState.State;
