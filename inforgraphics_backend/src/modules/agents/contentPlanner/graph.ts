import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { createChatModel, hasLlm } from "../../../lib/llm";
import { contentPlanSchema, type ContentPlan } from "../../../types/contentPlan";
import { buildFallbackContentPlan, type BriefInput } from "./fallback";
import {
  buildContentPlannerSystemPrompt,
  buildContentPlannerUserPrompt,
} from "./prompts";

function extractJsonObject(text: string): string {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("No JSON object in model response");
  }
  return text.slice(start, end + 1);
}

const ContentPlannerState = Annotation.Root({
  brief: Annotation<BriefInput>,
  contentPlan: Annotation<ContentPlan | null>,
  error: Annotation<string | null>,
});

async function planWithLlm(brief: BriefInput): Promise<ContentPlan> {
  const model = createChatModel(0.5);
  const response = await model.invoke([
    new SystemMessage(buildContentPlannerSystemPrompt()),
    new HumanMessage(buildContentPlannerUserPrompt(brief)),
  ]);
  const raw =
    typeof response.content === "string"
      ? response.content
      : JSON.stringify(response.content);
  const parsed = JSON.parse(extractJsonObject(raw));
  return contentPlanSchema.parse(parsed);
}

async function normalizeBriefNode(
  state: typeof ContentPlannerState.State
): Promise<Partial<typeof ContentPlannerState.State>> {
  return {
    brief: {
      topic: state.brief.topic.trim(),
      audience: state.brief.audience?.trim(),
      tone: state.brief.tone?.trim(),
      bullets: state.brief.bullets?.map((b) => b.trim()).filter(Boolean),
    },
  };
}

async function planContentNode(
  state: typeof ContentPlannerState.State
): Promise<Partial<typeof ContentPlannerState.State>> {
  try {
    if (!hasLlm()) {
      return { contentPlan: buildFallbackContentPlan(state.brief), error: null };
    }
    const contentPlan = await planWithLlm(state.brief);
    return { contentPlan, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Content planning failed";
    return {
      contentPlan: buildFallbackContentPlan(state.brief),
      error: `LLM fallback used: ${message}`,
    };
  }
}

async function validatePlanNode(
  state: typeof ContentPlannerState.State
): Promise<Partial<typeof ContentPlannerState.State>> {
  if (!state.contentPlan) {
    return { contentPlan: buildFallbackContentPlan(state.brief) };
  }
  const validated = contentPlanSchema.parse(state.contentPlan);
  return { contentPlan: validated };
}

const graph = new StateGraph(ContentPlannerState)
  .addNode("normalizeBrief", normalizeBriefNode)
  .addNode("planContent", planContentNode)
  .addNode("validatePlan", validatePlanNode)
  .addEdge(START, "normalizeBrief")
  .addEdge("normalizeBrief", "planContent")
  .addEdge("planContent", "validatePlan")
  .addEdge("validatePlan", END);

const compiledGraph = graph.compile();

export async function runContentPlanner(brief: BriefInput): Promise<{
  contentPlan: ContentPlan;
  warning?: string;
}> {
  const result = await compiledGraph.invoke({
    brief,
    contentPlan: null,
    error: null,
  });
  return {
    contentPlan: result.contentPlan!,
    warning: result.error ?? undefined,
  };
}
